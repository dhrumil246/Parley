import Resolver from '@forge/resolver';
import { forgeKv } from './platform/kvs';
import { forgeQueues } from './platform/queue';
import { forgeRealtime } from './platform/realtime';
import { forgeLlm } from './platform/llm';
import { jiraAsApp, jiraAsUser } from './platform/jira';
import { loadWork } from './platform/workLoader';
import { getSettings, saveSettings } from './db/settings';
import { getSummit, listSummits, listTurns } from './db/summits';
import { pendingDeals, dealForSummit } from './db/deals';
import { listDecisions } from './db/decisions';
import { getReversal, overrideReversal, setReversalStatus } from './db/reversals';
import { runSummitEvent, type SummitState } from './core/summit/protocol';
import { Budget } from './core/budget';
import { HttpError } from './platform/jira';
import { cleanSettings, isAdminResponse, jiraEventToChange, pageEventToChange, shouldEnqueue } from './handlers/logic';
import { prefilter } from './core/decisions/prefilter';
import { processChange } from './handlers/pipeline';
import { startSummit, approveDeal, rejectDeal, editCheck, whyForItem, forecastWork, scanStep, type ScanState } from './handlers/service';
import { getDecision } from './db/decisions';
import { db, appDeps, rememberSite, userView, newId, today, site } from './handlers/deps';
import { rovoStartSummit, rovoExplainDeal, rovoWhyIsThis, rovoListDecisions, rovoCheckReversal, type RovoDeps } from './handlers/rovo';
import { adfToText } from './core/decisions/reconstruct';
import { nightlyTick, localClock } from './handlers/scheduled';
import { graphContext } from './handlers/graphContext';
import { applyWhatIf } from './core/forecast/whatif';
import { twgRelated, twgPeople } from './platform/teamworkGraph';

const resolver = new Resolver();
type Req = { payload: any; context: any };
const def = (name: string, fn: (r: Req) => Promise<unknown>) =>
  resolver.define(name, async (r: Req) => { await rememberSite(r.context); return fn(r); });

const isAdmin = async () => isAdminResponse(await jiraAsUser().get('/rest/api/3/mypermissions?permissions=ADMINISTER').catch(() => null));
/** Summit and forecast data span every team project: only people who can browse all of them see it. Fails closed. */
async function assertBrowses(projectKeys: string[]) {
  if (!projectKeys.length) throw new Error('Parley has no teams set up yet. An admin can add them in Settings.');
  for (const k of new Set(projectKeys)) {
    const r = await jiraAsUser().get<any>(`/rest/api/3/mypermissions?projectKey=${encodeURIComponent(k)}&permissions=BROWSE_PROJECTS`).catch(() => null);
    if (r?.permissions?.BROWSE_PROJECTS?.havePermission !== true) throw new Error(`You need access to project ${k} to see Parley summits.`);
  }
}
const teamProjects = async () => (await getSettings(forgeKv)).teams.map((t) => t.projectKey);
/** Also checks the projects a stored summit actually covered, in case teams changed since it ran. */
const summitProjects = (agenda: { bucketIds: string[] }[]) => agenda.flatMap((c) => c.bucketIds.map((b) => b.split('-')[0]));
const gated = (fn: (r: Req) => Promise<unknown>) => async (r: Req) => { await assertBrowses(await teamProjects()); return fn(r); };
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

def('startSummit', gated(async () => startSummit({ sql: await db(), queue: forgeQueues, work: userWork, today: today(), trigger: 'manual' })));
def('listSummits', gated(async () => {
  const sql = await db();
  return Promise.all((await listSummits(sql, 20)).map(async (s) => {
    const d = await dealForSummit(sql, s.id);
    return { ...s, dealStatus: d?.status ?? null, changes: d?.operations.length ?? 0 };
  }));
}));
def('getSummit', gated(async ({ payload }) => {
  const sql = await db();
  const summit = await getSummit(sql, String(payload.id));
  if (!summit) return { summit: null, turns: [], deal: null };
  await assertBrowses(summitProjects(summit.agenda).concat(await teamProjects()));
  return { summit, turns: await listTurns(sql, summit.id), deal: await dealForSummit(sql, summit.id) };
}));
def('pendingDeals', gated(async () => pendingDeals(await db())));
def('approveDeal', async ({ payload, context }) => {
  const s = await getSettings(forgeKv);
  return approveDeal(String(payload.dealId), { sql: await db(), jira: jiraAsUser(), teams: s.teams, approverId: context.accountId, newId: newId('D') });
});
def('rejectDeal', async ({ payload }) => rejectDeal(String(payload.dealId), { sql: await db(), canEdit: editCheck(jiraAsUser()) }));

def('listDecisions', async ({ context }) => {
  const sql = await db();
  const v = await userView(sql, (await rememberSite(context)).siteUrl);
  const out = [];
  for (const d of await listDecisions(sql)) if (await v.canSee(d)) out.push(v.withUrls(d));
  return v.named(out);
});
def('whyForItem', async ({ payload, context }) => {
  const key = String(context.extension?.issue?.key ?? payload?.key ?? '');
  if (!key) return { decisions: [], reversals: [] };
  const sql = await db();
  const v = await userView(sql, (await rememberSite(context)).siteUrl);
  if (!(await v.resolver.exists({ type: 'jira-issue', key }).catch(() => false))) return { key, decisions: [], reversals: [] };
  const w = await whyForItem(key, { sql, canSee: v.canSee });
  const issueId = String(context.extension?.issue?.key === key && context.extension?.issue?.id
    ? context.extension.issue.id : (await jiraAsUser().get<any>(`/rest/api/3/issue/${encodeURIComponent(key)}?fields=summary`)).id);
  const decisions = await listDecisions(sql, { status: 'active' });
  const graph = await graphContext(key, {
    related: (kind) => twgRelated(String(context.cloudId), issueId, kind),
    decisions: async () => decisions, canSee: v.canSee,
    people: (pageId) => twgPeople(String(context.cloudId), pageId),
  });
  const relatedIds = new Set(graph.related.flatMap((r) => r.decisionIds));
  console.info(`parley graph ${key}: ${graph.status} related=${graph.related.length} decisions=${relatedIds.size} people=${Object.keys(graph.people).length}`);
  const revDecisions = await v.named(w.reversals.map((r) => v.withUrls(r.decision)));
  return { key, decisions: await v.named(w.decisions.map(v.withUrls)), reversals: w.reversals.map((r, i) => ({ ...r, decision: revDecisions[i] })),
    graph: { ...graph, decisions: await v.named(decisions.filter((d) => relatedIds.has(d.id)).map(v.withUrls)) } };
});
/** Acting on a reversal needs edit rights on the flagged issue and sight of the decision it reverses. */
async function ownReversal(sql: Awaited<ReturnType<typeof db>>, id: string, context: any) {
  const r = await getReversal(sql, id);
  const d = r && (await getDecision(sql, r.decisionId));
  if (!r || !d) throw new Error('This flag no longer exists.');
  const v = await userView(sql, (await rememberSite(context)).siteUrl);
  if (!(await v.canSee(d)) || !(await editCheck(jiraAsUser())(r.itemKey))) throw new Error(`You need edit access to ${r.itemKey} and to the decision's source.`);
  return r;
}
def('overrideReversal', async ({ payload, context }) => {
  const sql = await db();
  const r = await ownReversal(sql, String(payload.reversalId), context);
  return overrideReversal(sql, r.id, String(payload.justification ?? ''), { newId: newId('D'), decidedBy: context.accountId });
});
def('reconsider', async ({ payload, context }) => {
  const sql = await db();
  const r = await ownReversal(sql, String(payload.reversalId), context);
  await setReversalStatus(sql, r.id, 'reconsidered');
  return { status: 'reconsidered' };
});

def('getForecast', gated(async () => {
  const w = await userWork();
  return { ...forecastWork(w, today()), buckets: w.buckets, teams: w.teams, estimated: w.estimated };
}));
def('whatIfForecast', gated(async ({ payload }) => {
  const w = await userWork();
  const day = today();
  const mod = {
    epicId: String(payload?.epicId ?? ''),
    dueWeeks: Number(payload?.dueWeeks) || 0,
    deScope: Number(payload?.deScope) || 0,
    paceFactor: Number(payload?.paceFactor) || 1,
    ignoreBlockers: payload?.ignoreBlockers === true,
  };
  return { before: forecastWork(w, day).forecast, after: forecastWork(applyWhatIf(w, mod), day).forecast };
}));
def('startHistoryScan', async () => {
  if (!(await isAdmin())) throw new Error('Only Jira admins can start a history scan.');
  const cur = await forgeKv.get<ScanState>(`scan:${(await forgeKv.get<string>('scan:current')) ?? ''}`);
  if (cur && cur.phase !== 'done') return { id: cur.id };
  const id = `scan-${Date.now()}`;
  await forgeKv.set('scan:current', id);
  await forgeKv.set(`scan:${id}`, { id, phase: 'issues', processed: 0, found: 0 });
  await forgeQueues.push('history-scan', { id, phase: 'issues', processed: 0 });
  return { id };
});
def('scanStatus', async ({ payload }) => forgeKv.get(`scan:${String(payload.id)}`));

export const handler = resolver.getDefinitions();

// ---- product triggers (filtered with ignoreSelf in the manifest) ----
export async function onJiraEvent(event: any) {
  const c = jiraEventToChange(event);
  const go = !!c && shouldEnqueue(c, await getSettings(forgeKv));
  console.info(`parley trigger ${event?.eventType} ${c?.source.key ?? '?'}: ${go ? 'queued' : 'skipped'}`);
  if (go) await forgeQueues.push('decision-extract', c);
}
export async function onPageEvent(event: any) {
  const c = pageEventToChange(event);
  const s = await getSettings(forgeKv);
  if (c && !s.killSwitch && s.enabledSpaces.includes(c.projectOrSpace) && prefilter(c)) await forgeQueues.push('decision-extract', c);
}

// ---- queue consumers ----
const body = (e: any) => e?.body ?? e?.payload ?? e;
export async function decisionExtract(event: any) {
  const c = body(event);
  const r = await processChange(c, await appDeps());
  console.info(`parley extract ${c?.source?.key}: decision=${r.decision ?? 'none'} reversal=${r.reversal}`);
}
export async function historyScan(event: any) {
  await scanStep(body(event) as ScanState, { ...(await appDeps()), kv: forgeKv, queue: forgeQueues });
}
export async function summitRound(event: any) {
  const deps = await appDeps();
  const exists = (key: string) => jiraAsApp.get(`/rest/api/3/issue/${encodeURIComponent(key)}?fields=summary`)
    .then(() => true, (e) => { if (e instanceof HttpError && e.status === 404) return false; throw e; });
  const state = body(event) as SummitState;
  const t0 = Date.now();
  const next = await runSummitEvent(state, {
    llm: forgeLlm, budget: deps.budget, resolver: deps.resolver, sql: deps.sql, publish: forgeRealtime, queue: forgeQueues,
    loadContext: async () => ({ ...(await loadWork(deps.settings, jiraAsApp, today())), decisions: await listDecisions(deps.sql, { status: 'active' }) }),
    issueExists: exists, newId: newId('DL'), today: today(),
  });
  console.info(`parley summit ${state.summitId} ${state.phase}#${state.round} -> ${next.phase}#${next.round} in ${Date.now() - t0}ms`);
}

// ---- Rovo actions (Summit Chair agent). Inputs may be model-made: identity and access come only from asUser calls. ----

async function rovoDeps(): Promise<RovoDeps> {
  const sql = await db();
  const s = await site();
  const v = await userView(sql, s.siteUrl);
  const settings = await getSettings(forgeKv);
  return {
    assertBrowses: async (ks) => assertBrowses(ks.concat(await teamProjects())),
    sql, appUrl: s.appUrl, canSee: v.canSee, withUrls: v.withUrls, resolver: v.resolver, llm: forgeLlm, budget: new Budget(forgeKv, settings),
    start: async () => { await assertBrowses(await teamProjects()); return startSummit({ sql, queue: forgeQueues, work: userWork, today: today(), trigger: 'manual' }); },
    issueText: async (key) => {
      const i = await jiraAsUser().get<any>(`/rest/api/3/issue/${encodeURIComponent(key)}?fields=summary,description`);
      return `${i.fields.summary ?? ''}\n${adfToText(i.fields.description)}`;
    },
  };
}
const rovo = (fn: (p: any, d: RovoDeps) => Promise<string>) => async (payload: any) => {
  try {
    const p = { ...payload, issueKey: payload?.issueKey || payload?.context?.jira?.issueKey };
    const out = await fn(p, await rovoDeps());
    console.info(`parley rovo ${fn.name} issue=${p.issueKey ?? '-'}: ${out.length} chars`);
    return out;
  }
  catch (e) { console.error('parley rovo action failed', e); return `Parley could not do that: ${(e as Error).message}`; }
};
export const rovoStart = rovo(rovoStartSummit);
export const rovoDeal = rovo(rovoExplainDeal);
export const rovoWhy = rovo(rovoWhyIsThis);
export const rovoDecisions = rovo(rovoListDecisions);
export const rovoReversal = rovo(rovoCheckReversal);

// ---- nightly summit (hourly scheduled trigger; acts in the 02:00 hour, site time) ----
export async function nightly() {
  const settings = await getSettings(forgeKv);
  const r = await nightlyTick({
    kv: forgeKv, settings,
    clock: async () => {
      const info = await jiraAsApp.get<any>('/rest/api/3/serverInfo').catch(() => null);
      return localClock(new Date(), typeof info?.serverTimeZone === 'string' ? info.serverTimeZone : 'UTC');
    },
    start: async () => startSummit({ sql: await db(), queue: forgeQueues, work: () => loadWork(settings, jiraAsApp, today()), today: today(), trigger: 'scheduled' }),
  });
  console.info(`parley nightly: ${r}`);
}
