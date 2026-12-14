import { titled } from '../core/decisions/reversal';
import type { Settings, Team, WorkBucket, Conflict, Decision } from '../core/types';
import type { Sql } from '../platform/sql';
import type { Kv } from '../platform/kvs';
import type { Enqueuer } from '../platform/queue';
import type { JiraClient } from '../platform/jira';
import { simulate } from '../core/forecast/montecarlo';
import { detectConflicts } from '../core/summit/conflicts';
import { initialState } from '../core/summit/protocol';
import { applyDeal, preflight } from '../core/summit/jiraOps';
import type { CitationResolver } from '../core/citations';
import { getDeal, claimDeal, saveDeal } from '../db/deals';
import { adfToText } from '../core/decisions/reconstruct';
import { createSummit } from '../db/summits';
import { listDecisions, getDecision } from '../db/decisions';
import { reversalsForItem, type Reversal } from '../db/reversals';
import { processChange, type PipelineDeps } from './pipeline';

export type Work = { teams: Team[]; buckets: WorkBucket[]; samplesByTeam: Record<string, number[]>; estimated: boolean; growthByBucket?: Record<string, number[]> };

export function forecastWork(w: Work, today: string) {
  const forecast = simulate(w.buckets, w.samplesByTeam, { startDate: today, estimated: w.estimated, growthByBucket: w.growthByBucket });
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
/** Preflight passes issue keys for edits and a bare project key for createIssue; ask Jira the matching question. */
export const editCheck = (jira: JiraClient) => async (key: string) => {
  const project = /^[A-Z][A-Z0-9_]*$/.test(key);
  const perm = project ? 'CREATE_ISSUES' : 'EDIT_ISSUES';
  const r = await jira.get<any>(`/rest/api/3/mypermissions?${project ? 'projectKey' : 'issueKey'}=${encodeURIComponent(key)}&permissions=${perm}`).catch(() => null);
  return r?.permissions?.[perm]?.havePermission === true;
};

export function approveDeal(dealId: string, deps: { sql: Sql; jira: JiraClient; teams: Team[]; approverId: string; newId: () => string }) {
  return applyDeal(dealId, { ...deps, canEdit: editCheck(deps.jira) });
}

/** Rejecting needs the same rights as approving: edit access to every issue the deal touches. */
export async function rejectDeal(dealId: string, deps: { sql: Sql; canEdit: (key: string) => Promise<boolean> }):
  Promise<{ status: 'rejected' | 'blocked' | 'invalid'; blocked?: string[] }> {
  const deal = await getDeal(deps.sql, dealId);
  if (!deal) return { status: 'invalid' };
  const pre = await preflight(deal, deps.canEdit);
  if (!pre.ok) return { status: 'blocked', blocked: pre.blocked };
  if (!(await claimDeal(deps.sql, deal.id, Math.random().toString(36).slice(2)))) return { status: 'invalid' };
  await saveDeal(deps.sql, { ...deal, status: 'rejected' });
  return { status: 'rejected' };
}

/** A decision born from a deal has no page to check: it is visible only if every issue it affects is. */
export function makeCanSee(r: CitationResolver) {
  const sees = (ref: Parameters<CitationResolver['exists']>[0]) => r.exists(ref).catch(() => false);
  return async (d: Decision): Promise<boolean> => {
    if (d.sourceRef.type !== 'decision') return sees(d.sourceRef);
    if (!d.affectedKeys.length) return false;
    for (const k of d.affectedKeys) if (!(await sees({ type: 'jira-issue', key: k }))) return false;
    return true;
  };
}

const visible = async <T>(xs: T[], ok: (x: T) => Promise<boolean>) => (await Promise.all(xs.map(async (x) => ((await ok(x)) ? [x] : [])))).flat();

/** `canSee` checks the decision's source as the viewer, so nobody reads a decision taken from a page or issue they can't open. */
export async function whyForItem(key: string, deps: { sql: Sql; canSee: (d: Decision) => Promise<boolean> }):
  Promise<{ decisions: Decision[]; reversals: (Reversal & { decision: Decision })[] }> {
  const decisions = await visible(await listDecisions(deps.sql, { affectedKey: key }), deps.canSee);
  const open = (await reversalsForItem(deps.sql, key)).filter((r) => r.status === 'open');
  const withDecision = (await Promise.all(open.map(async (r) => ({ ...r, decision: await getDecision(deps.sql, r.decisionId) }))))
    .map((r) => (r.decision ? { ...r, explanation: titled(r.explanation, r.decision) } : r))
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

/** Atlassian account ids look like "712020:uuid" or 24 hex chars; people should see names. Unknown ids show as no one rather than an id. */
const ACCOUNT_ID = /^(\d+:[0-9a-f-]{36}|[0-9a-f]{24})$/i;
export const isAccountId = (s: string | null) => !!s && ACCOUNT_ID.test(s);
export async function withDeciderNames<T extends Pick<Decision, 'decidedBy'>>(ds: T[], name: (accountId: string) => Promise<string | null>): Promise<T[]> {
  const cache = new Map<string, Promise<string | null>>();
  const look = (id: string) => { if (!cache.has(id)) cache.set(id, name(id).catch(() => null)); return cache.get(id)!; };
  return Promise.all(ds.map(async (d) => (d.decidedBy && ACCOUNT_ID.test(d.decidedBy) ? { ...d, decidedBy: await look(d.decidedBy) } : d)));
}
