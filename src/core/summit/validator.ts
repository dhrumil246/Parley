import type { Deal, Decision, ForecastSummary, Operation, Team, ValidationError, WorkBucket } from '../types';
import type { CitationResolver } from '../citations';
import { simulate } from '../forecast/montecarlo';

const WEEK = 7 * 864e5;
const MIN_JUSTIFICATION = 20;

export function opIssueKeys(op: Operation): string[] {
  switch (op.kind) {
    case 'addLink': return [op.fromKey, op.toKey];
    case 'createIssue': return [];
    default: return [op.issueKey];
  }
}

/** Pure what-if: returns new buckets with the deal's operations applied. */
export function applyOpsToBuckets(buckets: WorkBucket[], ops: Operation[], teams: Team[]): WorkBucket[] {
  const out = buckets.map((b) => ({ ...b, dependsOn: [...b.dependsOn], issueKeys: [...b.issueKeys] }));
  const bucketOfIssue = (k: string) => out.find((b) => b.id === k || b.issueKeys.includes(k));
  const earliestOf = (teamId: string) => out.filter((b) => b.teamId === teamId).sort((a, b) => a.targetDate.localeCompare(b.targetDate))[0];
  const take = (k: string) => {
    const b = out.find((x) => x.issueKeys.includes(k));
    if (b) { b.issueKeys = b.issueKeys.filter((x) => x !== k); b.remaining = Math.max(0, b.remaining - 1); }
    return b;
  };
  for (const op of ops) {
    switch (op.kind) {
      case 'descope': take(op.issueKey); break;
      case 'reassign': {
        const target = earliestOf(op.toTeamId);
        if (target && take(op.issueKey)) { target.issueKeys.push(op.issueKey); target.remaining += 1; }
        break;
      }
      case 'changeDueDate': { const b = out.find((x) => x.id === op.issueKey); if (b) b.targetDate = op.dueDate; break; }
      case 'createIssue': {
        const team = teams.find((t) => t.projectKey === op.projectKey);
        const b = team && earliestOf(team.id);
        if (b) b.remaining += 1;
        break;
      }
      case 'addLink': {
        if (op.linkType !== 'Blocks') break;
        const blocker = bucketOfIssue(op.fromKey), blocked = bucketOfIssue(op.toKey);
        if (blocker && blocked && blocker !== blocked && !blocked.dependsOn.includes(blocker.id)) blocked.dependsOn.push(blocker.id);
        break;
      }
      case 'moveSprint': break;
    }
  }
  return out;
}

function loadRatio(buckets: WorkBucket[], t: Team, today: string): { work: number; limit: number } {
  const mine = buckets.filter((b) => b.teamId === t.id);
  if (!mine.length) return { work: 0, limit: Infinity };
  const latest = mine.map((b) => b.targetDate).sort().at(-1)!;
  const weeks = Math.max(1, (Date.parse(latest) - Date.parse(today)) / WEEK);
  return { work: mine.reduce((s, b) => s + b.remaining, 0), limit: weeks * 1.2 * t.capacityPerWeek };
}

export async function validateDeal(deal: Deal, ctx: {
  teams: Team[]; buckets: WorkBucket[]; decisions: Decision[]; resolver: CitationResolver;
  issueExists: (key: string) => Promise<boolean>; today: string;
}): Promise<ValidationError[]> {
  const errors: ValidationError[] = [];
  const teamIds = new Set(ctx.teams.map((t) => t.id));

  for (const op of deal.operations) {
    for (const ev of op.evidence) {
      if (!(await ctx.resolver.exists(ev).catch(() => false)))
        errors.push({ code: 'citation_unresolved', message: `Cited ${ev.type} ${ev.key} could not be found.`, ref: ev.key });
    }
    for (const k of opIssueKeys(op)) {
      if (!(await ctx.issueExists(k).catch(() => false))) errors.push({ code: 'unknown_issue', message: `Issue ${k} does not exist.`, ref: k });
    }
    if (op.kind === 'reassign' && !teamIds.has(op.toTeamId))
      errors.push({ code: 'unknown_team', message: `Team ${op.toTeamId} is not configured.`, ref: op.toTeamId });
  }

  // Only blame the deal for overload it adds.
  const after = applyOpsToBuckets(ctx.buckets, deal.operations, ctx.teams);
  for (const t of ctx.teams) {
    const b = loadRatio(ctx.buckets, t, ctx.today), a = loadRatio(after, t, ctx.today);
    if (a.work > b.work && a.work > a.limit)
      errors.push({ code: 'capacity_exceeded', message: `${t.name} would have ${a.work} items against capacity for ~${Math.round(a.limit)}.`, ref: t.id });
  }

  const touched = new Set(deal.operations.flatMap(opIssueKeys));
  for (const d of ctx.decisions) {
    if (d.status !== 'active' || !d.affectedKeys.some((k) => touched.has(k))) continue;
    if (deal.respects.includes(d.id)) continue;
    const o = deal.overrides.find((x) => x.decisionId === d.id);
    if (o && o.justification.trim().length >= MIN_JUSTIFICATION) continue;
    errors.push({ code: 'decision_violated', ref: d.id,
      message: o ? `Override of "${d.title}" needs a real justification.` : `Touches "${d.title}" without respecting or overriding it.` });
  }
  return errors;
}

export function scoreDeal(deal: Deal, buckets: WorkBucket[], samples: Record<string, number[]>, teams: Team[], startDate: string, estimated = false, growthByBucket?: Record<string, number[]>):
  { before: ForecastSummary; after: ForecastSummary } {
  return {
    before: simulate(buckets, samples, { startDate, estimated, growthByBucket }),
    after: simulate(applyOpsToBuckets(buckets, deal.operations, teams), samples, { startDate, estimated, growthByBucket }),
  };
}
