import type { Settings, Team, WorkBucket, Conflict, Decision } from '../core/types';
import type { Sql } from '../platform/sql';
import type { Kv } from '../platform/kvs';
import type { Enqueuer } from '../platform/queue';
import type { JiraClient } from '../platform/jira';
import { simulate } from '../core/forecast/montecarlo';
import { detectConflicts } from '../core/summit/conflicts';
import { initialState } from '../core/summit/protocol';
import { applyDeal } from '../core/summit/jiraOps';
import { adfToText } from '../core/decisions/reconstruct';
import { createSummit } from '../db/summits';
import { listDecisions, getDecision } from '../db/decisions';
import { reversalsForItem, type Reversal } from '../db/reversals';
import { processChange, type PipelineDeps } from './pipeline';

export type Work = { teams: Team[]; buckets: WorkBucket[]; samplesByTeam: Record<string, number[]>; estimated: boolean };

export function forecastWork(w: Work, today: string) {
  const forecast = simulate(w.buckets, w.samplesByTeam, { startDate: today, estimated: w.estimated });
  return { forecast, conflicts: detectConflicts(w.buckets, forecast, w.teams, today) };
}

export async function startSummit(deps: { sql: Sql; queue: Enqueuer; work: () => Promise<Work>; today: string; trigger: 'manual' | 'scheduled' }):
  Promise<{ summitId: string; conflicts: Conflict[] }> {
  const { conflicts } = forecastWork(await deps.work(), deps.today);
  const s = await createSummit(deps.sql, { trigger: deps.trigger, status: conflicts.length ? 'queued' : 'no_conflicts', agenda: conflicts });
  if (conflicts.length) await deps.queue.push('summit-round', initialState(s.id, conflicts));
  return { summitId: s.id, conflicts };
}

/** `jira` is the approver's asUser client: Jira's own permissions guard both the preflight and every write. */
export function approveDeal(dealId: string, deps: { sql: Sql; jira: JiraClient; teams: Team[]; approverId: string; newId: () => string }) {
  const canEdit = async (key: string) => {
    const r = await deps.jira.get<any>(`/rest/api/3/mypermissions?issueKey=${encodeURIComponent(key)}&permissions=EDIT_ISSUES`).catch(() => null);
    return r?.permissions?.EDIT_ISSUES?.havePermission === true;
  };
  return applyDeal(dealId, { ...deps, canEdit });
}

const visible = async <T>(xs: T[], ok: (x: T) => Promise<boolean>) => (await Promise.all(xs.map(async (x) => ((await ok(x)) ? [x] : [])))).flat();

/** `canSee` checks the decision's source as the viewer, so nobody reads a decision taken from a page or issue they can't open. */
export async function whyForItem(key: string, deps: { sql: Sql; canSee: (d: Decision) => Promise<boolean> }):
  Promise<{ decisions: Decision[]; reversals: (Reversal & { decision: Decision })[] }> {
  const decisions = await visible(await listDecisions(deps.sql, { affectedKey: key }), deps.canSee);
  const open = (await reversalsForItem(deps.sql, key)).filter((r) => r.status === 'open');
  const withDecision = (await Promise.all(open.map(async (r) => ({ ...r, decision: await getDecision(deps.sql, r.decisionId) }))))
    .filter((r): r is Reversal & { decision: Decision } => r.decision !== null);
  return { decisions, reversals: await visible(withDecision, (r) => deps.canSee(r.decision)) };
}

export interface ScanState { id: string; phase: 'issues' | 'pages' | 'done'; cursor?: string; processed: number; found?: number }
const ISSUE_LIMIT = 200, PAGE_LIMIT = 50, BATCH = 25;

/** One batch of the 90-day history scan per queue event; progress lives in KV `scan:{id}` for the UI. */
export async function scanStep(s: ScanState, deps: PipelineDeps & { kv: Kv; queue: Enqueuer }): Promise<ScanState> {
  let next: ScanState = { ...s, found: s.found ?? 0 };
  const record = async (c: Parameters<typeof processChange>[0]) => {
    try { if ((await processChange(c, deps, { checkReversal: false })).decision === "inserted") next.found!++; }
    catch (e) { if ((e as Error).name === "BudgetExhausted") throw e; console.error("scan item failed", e); } // one bad item must not stop the scan
    next.processed++;
  };
  try {
    if (s.phase === 'issues' && deps.settings.enabledProjects.length) {
      const r = await deps.jira.post<any>('/rest/api/3/search/jql', {
        jql: `project in (${deps.settings.enabledProjects.map((k) => `"${k}"`).join(',')}) AND updated >= -90d ORDER BY updated DESC`,
        fields: ['summary', 'description', 'comment'], maxResults: BATCH, ...(s.cursor ? { nextPageToken: s.cursor } : {}) });
      for (const i of r.issues ?? []) {
        const comments = (i.fields.comment?.comments ?? []).map((c: any) => adfToText(c.body)).join('\n');
        await record({ source: { type: 'jira-issue', key: i.key }, version: 'scan', projectOrSpace: i.key.split('-')[0], title: i.fields.summary ?? i.key,
          changedFields: [], newComment: [adfToText(i.fields.description), comments].filter(Boolean).join('\n') });
      }
      next = r.nextPageToken && next.processed < ISSUE_LIMIT ? { ...next, cursor: r.nextPageToken } : { ...next, phase: 'pages', cursor: undefined };
    } else if (s.phase !== 'done') {
      const pagesSeen = next.processed;
      for (const space of deps.settings.enabledSpaces) {
        const sp = await deps.confluence.get<any>(`/wiki/api/v2/spaces?keys=${encodeURIComponent(space)}`);
        const id = sp.results?.[0]?.id; if (!id) continue;
        const pages = await deps.confluence.get<any>(`/wiki/api/v2/spaces/${id}/pages?body-format=storage&sort=-modified-date&limit=${BATCH}`);
        for (const p of pages.results ?? []) {
          if (next.processed - pagesSeen >= PAGE_LIMIT) break;
          await record({ source: { type: 'confluence-page', key: String(p.id) }, version: `v${p.version?.number ?? 0}`, projectOrSpace: space,
            title: p.title, changedFields: [], bodyText: String(p.body?.storage?.value ?? '').replace(/<[^>]+>/g, ' ') });
        }
      }
      next = { ...next, phase: 'done' };
    } else next = { ...next, phase: 'done' };
  } catch (e) {
    if ((e as Error).name !== 'BudgetExhausted') throw e;
    next = { ...next, phase: 'done' };
  }
  await deps.kv.set(`scan:${s.id}`, next);
  if (next.phase !== 'done') await deps.queue.push('history-scan', next);
  return next;
}
