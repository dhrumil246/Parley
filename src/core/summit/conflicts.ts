import type { Conflict, ForecastSummary, Team, WorkBucket } from '../types';

const WEEK = 7 * 864e5;

export function detectConflicts(buckets: WorkBucket[], f: ForecastSummary, teams: Team[], today: string): Conflict[] {
  const fc = new Map(f.buckets.map((x) => [x.bucketId, x]));
  const byId = new Map(buckets.map((b) => [b.id, b]));
  const out: Conflict[] = [];

  for (const a of buckets) {
    for (const depId of a.dependsOn) {
      const dep = byId.get(depId);
      const fa = fc.get(a.id), fd = fc.get(depId);
      if (!dep || !fa || !fd || dep.teamId === a.teamId) continue;
      if (fd.p50Finish > a.targetDate && fa.pSlip >= 0.3) {
        out.push({
          id: `dep:${dep.id}->${a.id}`, kind: 'dependency', teamIds: [a.teamId, dep.teamId], bucketIds: [a.id, dep.id],
          description: `${a.title} (due ${a.targetDate}) waits on ${dep.title}, forecast to finish ${fd.p50Finish} (p50).`,
          evidence: [{ type: 'jira-issue', key: a.id }, { type: 'jira-issue', key: dep.id }],
        });
      }
    }
  }

  for (const t of teams) {
    const mine = buckets.filter((b) => b.teamId === t.id);
    if (mine.length === 0 || t.capacityPerWeek <= 0) continue;
    const latest = mine.map((b) => b.targetDate).sort().at(-1)!;
    const weeks = Math.max(1, (Date.parse(latest) - Date.parse(today)) / WEEK);
    const work = mine.reduce((s, b) => s + b.remaining, 0);
    if (work / t.capacityPerWeek > weeks * 1.2) {
      out.push({
        id: `cap:${t.id}`, kind: 'overcapacity', teamIds: [t.id], bucketIds: mine.map((b) => b.id),
        description: `${t.name} has ${work} open items but capacity for ~${Math.round(weeks * t.capacityPerWeek)} before ${latest}.`,
        evidence: mine.map((b) => ({ type: 'jira-issue' as const, key: b.id })),
      });
    }
  }

  const severity = (c: Conflict) => Math.max(0, ...c.bucketIds.map((id) => fc.get(id)?.pSlip ?? 0));
  return out.sort((x, y) => severity(y) - severity(x));
}
