/**
 * Backtest Parley's slip forecaster on Apache Kafka's public Jira history.
 *   npx tsx scripts/build-backtest.ts            (uses data/kafka-history.json if present)
 *   npx tsx scripts/build-backtest.ts --refresh  (re-downloads it)
 *
 * Bucket = a Kafka minor release (x.y.0). Target = previous minor release + median of the earlier release gaps
 * (Kafka plans time-based releases; their per-release plan dates live on a wiki we don't scrape).
 * Snapshots at 8, 4 and 2 weeks before that target. Remaining = the release's issues open at that moment.
 * Throughput = issues resolved per week into any minor release over the 12 weeks before the snapshot.
 * Slipped = the release shipped after its target.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { runBacktest, priorShapeFrom, type BacktestSnapshot } from '../src/core/forecast/backtest';
import { weeklyResolvedFromChangelog } from '../src/core/forecast/throughput';

const JIRA = 'https://issues.apache.org/jira/rest/api/2';
const CACHE = 'data/kafka-history.json';
const OUT = 'static/app/public/backtest.json';
const DAY = 864e5;

interface History { fetchedAt: string; versions: { name: string; releaseDate: string }[]; issues: { key: string; created: string; resolved: string | null; fixVersions: string[] }[] }

const get = async (url: string) => {
  const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'parley-backtest' } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json() as Promise<any>;
};
const minor = (n: string) => /^\d+\.\d+\.0$/.test(n);

async function download(): Promise<History> {
  const versions = (await get(`${JIRA}/project/KAFKA/versions`) as any[])
    .filter((v) => v.released && v.releaseDate && minor(v.name))
    .map((v) => ({ name: v.name as string, releaseDate: v.releaseDate as string }))
    .sort((a, b) => a.releaseDate.localeCompare(b.releaseDate));
  const jql = `project = KAFKA AND fixVersion in (${versions.map((v) => `"${v.name}"`).join(',')}) ORDER BY key ASC`;
  const issues: History['issues'] = [];
  for (let at = 0; ; at += 1000) {
    const q = new URLSearchParams({ jql, fields: 'fixVersions,created,resolutiondate', maxResults: '1000', startAt: String(at) });
    const r = await get(`${JIRA}/search?${q}`);
    for (const i of r.issues) issues.push({ key: i.key, created: i.fields.created.slice(0, 10), resolved: i.fields.resolutiondate?.slice(0, 10) ?? null,
      fixVersions: i.fields.fixVersions.map((f: any) => f.name).filter(minor) });
    console.log(`fetched ${issues.length}/${r.total}`);
    if (at + 1000 >= r.total) break;
  }
  return { fetchedAt: new Date().toISOString().slice(0, 10), versions, issues };
}

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)];

function snapshots(h: History, growth: boolean): BacktestSnapshot[] {
  const out: BacktestSnapshot[] = [];
  const minorResolved = h.issues.filter((i) => i.resolved && i.fixVersions.length).map((i) => i.resolved!);
  const vs = h.versions;
  for (let k = 4; k < vs.length; k++) { // needs 3 earlier gaps before predicting a target
    const gaps = vs.slice(1, k).map((v, j) => Date.parse(v.releaseDate) - Date.parse(vs[j].releaseDate));
    const target = iso(Date.parse(vs[k - 1].releaseDate) + median(gaps));
    const v = vs[k];
    for (const weeks of [8, 4, 2]) {
      const asOf = iso(Date.parse(target) - weeks * 7 * DAY);
      if (asOf <= vs[k - 1].releaseDate) continue; // the previous release hadn't shipped yet: no plan to judge
      if (asOf >= v.releaseDate) continue; // already shipped: nothing left to forecast
      const remaining = h.issues.filter((i) => i.fixVersions.includes(v.name) && i.created <= asOf && (!i.resolved || i.resolved > asOf)).length;
      // Arrivals: this release's issues created per week over the 12 weeks before the snapshot (past only).
      const created = h.issues.filter((i) => i.fixVersions.includes(v.name) && i.created <= asOf).map((i) => i.created);
      out.push({ asOf, samplesByTeam: { kafka: weeklyResolvedFromChangelog(minorResolved, 12, asOf) },
        ...(growth ? { growthByBucket: { [`${v.name}@${weeks}w`]: weeklyResolvedFromChangelog(created, 12, asOf) } } : {}),
        buckets: [{ id: `${v.name}@${weeks}w`, teamId: 'kafka', title: `Kafka ${v.name}`, targetDate: target, remaining, dependsOn: [], issueKeys: [] }],
        actualFinish: { [`${v.name}@${weeks}w`]: v.releaseDate } });
    }
  }
  return out;
}

const h: History = !process.argv.includes('--refresh') && existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : await download();
mkdirSync('data', { recursive: true });
writeFileSync(CACHE, JSON.stringify(h));

const growth = !process.argv.includes('--no-growth');
const snaps = snapshots(h, growth);
const versionsScored = new Set(snaps.map((s) => s.buckets[0].title)).size;
const result = runBacktest(snaps, { runs: 2000, seed: 7, now: h.fetchedAt,
  source: `Apache Kafka public Jira (issues.apache.org), ${versionsScored} minor releases ${snaps[0]?.buckets[0].title.slice(6)}–${snaps.at(-1)?.buckets[0].title.slice(6)}, `
    + `${h.issues.length} issues fetched ${h.fetchedAt}. Target = previous release + median earlier gap; snapshots 8/4/2 weeks before target. Scope growth ${growth ? 'on' : 'off'}.` });
writeFileSync(OUT, JSON.stringify({ ...result, snapshots: snaps.map((s) => ({ asOf: s.asOf, release: s.buckets[0].title, target: s.buckets[0].targetDate,
  remaining: s.buckets[0].remaining, actual: Object.values(s.actualFinish)[0] })) }, null, 1));

const weekly = weeklyResolvedFromChangelog(h.issues.filter((i) => i.resolved && i.fixVersions.length).map((i) => i.resolved!), 52 * 5, h.fetchedAt).filter((x) => x > 0);
console.log({ growth, n: result.n, hitRate: result.hitRate, brier: result.brier, baseRate: result.baseRate, priorShape: priorShapeFrom(weekly) });
