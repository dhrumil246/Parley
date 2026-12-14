import type { BucketForecast, ForecastSummary, WorkBucket } from '../types';
import { mulberry32 } from './rng';

const addWeeks = (start: string, w: number) => new Date(Date.parse(start) + w * 7 * 864e5).toISOString().slice(0, 10);

/**
 * Weekly-step Monte Carlo. Each week every team draws a throughput sample and spends it on its ready buckets
 * (all dependsOn finished in an earlier week), earliest targetDate first. Finish = end of the week remaining hits 0.
 * Optional scope growth adds each open bucket's sampled weekly arrivals at the end of every week.
 */
export function simulate(
  buckets: WorkBucket[],
  samplesByTeam: Record<string, number[]>,
  opts: { runs?: number; seed?: number; startDate: string; horizonWeeks?: number; estimated?: boolean; growthByBucket?: Record<string, number[]> },
): ForecastSummary {
  const { runs = 2000, seed = 1, startDate, horizonWeeks = 52, estimated = false, growthByBucket = {} } = opts;
  if (buckets.length === 0) return { buckets: [], expectedSlips: 0, estimated: false };

  const rand = mulberry32(seed);
  const randGrowth = mulberry32(seed + 7919); // separate stream: adding growth never reshuffles throughput draws
  const order = [...buckets].sort((a, b) => a.targetDate.localeCompare(b.targetDate));
  const teams = [...new Set(buckets.map((b) => b.teamId))];
  const finishes: Record<string, number[]> = Object.fromEntries(buckets.map((b) => [b.id, []]));

  for (let r = 0; r < runs; r++) {
    const left = new Map(buckets.map((b) => [b.id, b.remaining]));
    const done = new Map<string, number>(); // bucketId -> finish week index (finishes at end of that week)
    for (const b of buckets) if (b.remaining <= 0) done.set(b.id, -1);

    for (let w = 0; w < horizonWeeks && done.size < buckets.length; w++) {
      const finishedThisWeek: string[] = [];
      for (const t of teams) {
        const s = samplesByTeam[t] ?? [0];
        let cap = s[Math.floor(rand() * s.length)];
        for (const b of order) {
          if (cap <= 0) break;
          if (b.teamId !== t || done.has(b.id)) continue;
          if (!b.dependsOn.every((d) => (done.get(d) ?? Infinity) < w)) continue;
          const use = Math.min(cap, left.get(b.id)!);
          cap -= use;
          left.set(b.id, left.get(b.id)! - use);
          if (left.get(b.id)! <= 1e-9) finishedThisWeek.push(b.id);
        }
      }
      for (const id of finishedThisWeek) done.set(id, w);
      // Scope growth: open buckets gain the week's new issues, drawn from their own recent arrivals.
      for (const b of buckets) {
        const g = growthByBucket[b.id];
        if (g?.length && !done.has(b.id)) left.set(b.id, left.get(b.id)! + g[Math.floor(randGrowth() * g.length)]);
      }
    }
    for (const b of buckets) finishes[b.id].push(done.get(b.id) ?? horizonWeeks);
  }

  const result: BucketForecast[] = buckets.map((b) => {
    const weeks = finishes[b.id].sort((x, y) => x - y);
    const dates = weeks.map((w) => addWeeks(startDate, w + 1));
    const pct = (p: number) => dates[Math.floor(p * (dates.length - 1))];
    return { bucketId: b.id, pSlip: dates.filter((d) => d > b.targetDate).length / runs, p50Finish: pct(0.5), p85Finish: pct(0.85) };
  });
  return { buckets: result, expectedSlips: result.reduce((s, b) => s + b.pSlip, 0), estimated };
}
