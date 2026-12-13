import Resolver from '@forge/resolver';
import { forgeKv } from './platform/kvs';
import { forgeQueues } from './platform/queue';
import { forgeRealtime } from './platform/realtime';
import { forgeLlm } from './platform/llm';
import { jiraAsApp, jiraAsUser } from './platform/jira';
import { loadWork } from './platform/workLoader';
import { getSettings, saveSettings } from './db/settings';
import { getSummit, listSummits, listTurns } from './db/summits';
import { getDeal, pendingDeals, dealForSummit, claimDeal, saveDeal } from './db/deals';
import { listDecisions } from './db/decisions';
import { getReversal, overrideReversal, setReversalStatus } from './db/reversals';
import { runSummitEvent, type SummitState } from './core/summit/protocol';
import { Budget } from './core/budget';
import { HttpError } from './platform/jira';
import { cleanSettings, isAdminResponse, jiraEventToChange, pageEventToChange, shouldEnqueue } from './handlers/logic';
import { prefilter } from './core/decisions/prefilter';
import { processChange } from './handlers/pipeline';
import { startSummit, approveDeal, whyForItem, forecastWork, scanStep, type ScanState } from './handlers/service';
import { db, appDeps, rememberSite, userView, newId, today } from './handlers/deps';

const resolver = new Resolver();
type Req = { payload: any; context: any };
const def = (name: string, fn: (r: Req) => Promise<unknown>) =>
  resolver.define(name, async (r: Req) => { await rememberSite(r.context); return fn(r); });

const isAdmin = async () => isAdminResponse(await jiraAsUser().get('/rest/api/3/mypermissions?permissions=ADMINISTER').catch(() => null));
const userWork = async () => loadWork(await getSettings(forgeKv), jiraAsUser(), today());

def('getSettings', async () => ({ settings: await getSettings(forgeKv), isAdmin: await isAdmin() }));
def('saveSettings', async ({ payload }) => {
  if (!(await isAdmin())) throw new Error('Only Jira admins can change Parley settings.');
  const s = cleanSettings(payload.settings);
  await saveSettings(forgeKv, s);
  return s;
});
def('budgetStatus', async () => {
  const s = await getSettings(forgeKv);
  return { cap: s.dailyTokenCap, remaining: await new Budget(forgeKv, s).remainingToday(), killSwitch: s.killSwitch };
});
def('listProjects', async () => ((await jiraAsUser().get<any>('/rest/api/3/project/search?maxResults=100')).values ?? [])
  .map((p: any) => ({ key: p.key, name: p.name })));

def('startSummit', async () => startSummit({ sql: await db(), queue: forgeQueues, work: userWork, today: today(), trigger: 'manual' }));
def('listSummits', async () => listSummits(await db(), 20));
def('getSummit', async ({ payload }) => {
  const sql = await db();
  return { summit: await getSummit(sql, payload.id), turns: await listTurns(sql, payload.id), deal: await dealForSummit(sql, payload.id) };
});
def('pendingDeals', async () => pendingDeals(await db()));
def('approveDeal', async ({ payload, context }) => {
  const s = await getSettings(forgeKv);
  return approveDeal(String(payload.dealId), { sql: await db(), jira: jiraAsUser(), teams: s.teams, approverId: context.accountId, newId: newId('D') });
});
def('rejectDeal', async ({ payload }) => {
  const sql = await db();
  const deal = await getDeal(sql, String(payload.dealId));
  if (!deal || !(await claimDeal(sql, deal.id, `reject-${Date.now()}`))) return { status: 'invalid' };
  await saveDeal(sql, { ...deal, status: 'rejected' });
  return { status: 'rejected' };
});

def('listDecisions', async ({ context }) => {
  const sql = await db();
  const v = await userView(sql, (await rememberSite(context)).siteUrl);
  const out = [];
  for (const d of await listDecisions(sql)) if (await v.canSee(d)) out.push(v.withUrls(d));
  return out;
});
def('whyForItem', async ({ payload, context }) => {
  const key = String(context.extension?.issue?.key ?? payload?.key ?? '');
  if (!key) return { decisions: [], reversals: [] };
  const sql = await db();
  const v = await userView(sql, (await rememberSite(context)).siteUrl);
  const w = await whyForItem(key, { sql, canSee: v.canSee });
  return { key, decisions: w.decisions.map(v.withUrls), reversals: w.reversals.map((r) => ({ ...r, decision: v.withUrls(r.decision) })) };
});
def('overrideReversal', async ({ payload, context }) =>
  overrideReversal(await db(), String(payload.reversalId), String(payload.justification ?? ''), { newId: newId('D'), decidedBy: context.accountId }));
def('reconsider', async ({ payload }) => {
  const sql = await db();
  if (!(await getReversal(sql, String(payload.reversalId)))) return { status: 'not_found' };
  await setReversalStatus(sql, String(payload.reversalId), 'reconsidered');
  return { status: 'reconsidered' };
});

def('getForecast', async () => {
  const w = await userWork();
  return { ...forecastWork(w, today()), buckets: w.buckets, teams: w.teams, estimated: w.estimated };
});
def('startHistoryScan', async () => {
  const id = `scan-${Date.now()}`;
  await forgeKv.set(`scan:${id}`, { id, phase: 'issues', processed: 0, found: 0 });
  await forgeQueues.push('history-scan', { id, phase: 'issues', processed: 0 });
  return { id };
});
def('scanStatus', async ({ payload }) => forgeKv.get(`scan:${String(payload.id)}`));

export const handler = resolver.getDefinitions();

// ---- product triggers (filtered with ignoreSelf in the manifest) ----
export async function onJiraEvent(event: any) {
  const c = jiraEventToChange(event);
  if (c && shouldEnqueue(c, await getSettings(forgeKv))) await forgeQueues.push('decision-extract', c);
}
export async function onPageEvent(event: any) {
  const c = pageEventToChange(event);
  const s = await getSettings(forgeKv);
  if (c && !s.killSwitch && s.enabledSpaces.includes(c.projectOrSpace) && prefilter(c)) await forgeQueues.push('decision-extract', c);
}

// ---- queue consumers ----
const body = (e: any) => e?.body ?? e?.payload ?? e;
export async function decisionExtract(event: any) { await processChange(body(event), await appDeps()); }
export async function historyScan(event: any) {
  await scanStep(body(event) as ScanState, { ...(await appDeps()), kv: forgeKv, queue: forgeQueues });
}
export async function summitRound(event: any) {
  const deps = await appDeps();
  const exists = (key: string) => jiraAsApp.get(`/rest/api/3/issue/${encodeURIComponent(key)}?fields=summary`)
    .then(() => true, (e) => { if (e instanceof HttpError && e.status === 404) return false; throw e; });
  await runSummitEvent(body(event) as SummitState, {
    llm: forgeLlm, budget: deps.budget, resolver: deps.resolver, sql: deps.sql, publish: forgeRealtime, queue: forgeQueues,
    loadContext: async () => ({ ...(await loadWork(deps.settings, jiraAsApp, today())), decisions: await listDecisions(deps.sql, { status: 'active' }) }),
    issueExists: exists, newId: newId('DL'), today: today(),
  });
}
