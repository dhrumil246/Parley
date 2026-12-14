import type { Sql } from '../platform/sql';
import type { Budget } from '../core/budget';
import type { Llm } from '../platform/llm';
import type { CitationResolver } from '../core/citations';
import type { Conflict, Decision, EvidenceRef } from '../core/types';
import { describeOp } from '../core/summit/protocol';
import { rankCandidates, judgeReversal } from '../core/decisions/reversal';
import { getDecision, listDecisions } from '../db/decisions';
import { getDeal, pendingDeals } from '../db/deals';
import { getSummit } from '../db/summits';
import { whyForItem, isAccountId } from './service';

/**
 * Rovo "Summit Chair" actions. Read-only except startSummit, which only queues a summit.
 * Deals are approved in the Parley page by a person, never from chat.
 */
export interface RovoDeps {
  sql: Sql; appUrl: string;
  canSee: (d: Decision) => Promise<boolean>;
  withUrls: (d: Decision) => Decision & { evidence: (EvidenceRef & { url?: string })[] };
  start: () => Promise<{ summitId: string; conflicts: Conflict[] }>;
  issueText: (key: string) => Promise<string>;
  /** Throws unless the user can browse every listed project (same gate as opening a summit). */
  assertBrowses: (projectKeys: string[]) => Promise<void>;
  llm: Llm; budget: Budget; resolver: CitationResolver;
}

const link = (d: RovoDeps) => `[Open Parley](${d.appUrl})`;
const visible = async (ds: Decision[], ok: RovoDeps['canSee']) => (await Promise.all(ds.map(async (x) => ((await ok(x)) ? [x] : [])))).flat();
const ISSUE = /^[A-Z][A-Z0-9_]*-\d+$/;

function cite(d: RovoDeps, dec: Decision): string {
  const ev = d.withUrls(dec).evidence.map((e) => (e.url ? `[${e.title ?? e.key}](${e.url})` : e.title ?? e.key));
  const when = dec.decidedAt ? `, ${dec.decidedAt.slice(0, 10)}` : '';
  const by = dec.decidedBy && !isAccountId(dec.decidedBy) ? ` by ${dec.decidedBy}` : '';
  return `**${dec.title}** (decided${by}${when}): ${dec.statement}${dec.rationale ? ` Why: ${dec.rationale}` : ''}${ev.length ? ` Evidence: ${ev.join(', ')}` : ''}`;
}

export async function rovoStartSummit(_: unknown, d: RovoDeps): Promise<string> {
  const { conflicts } = await d.start();
  if (!conflicts.length) return `No cross-team conflicts right now, so no summit is needed. ${link(d)}`;
  return [`Summit convened on ${conflicts.length} conflict${conflicts.length > 1 ? 's' : ''}:`,
    ...conflicts.map((c) => `- ${c.description}`),
    `Delegates are negotiating now. Watch it and approve or reject the deal here: ${link(d)}`].join('\n');
}

export async function rovoExplainDeal(p: { dealId?: string }, d: RovoDeps): Promise<string> {
  const deal = p.dealId ? await getDeal(d.sql, p.dealId) : (await pendingDeals(d.sql))[0] ?? null;
  if (!deal) return 'No deals yet. Ask me to start a summit.';
  const summit = await getSummit(d.sql, deal.summitId);
  const keys = [...(summit?.agenda ?? []).flatMap((c) => c.bucketIds),
    ...deal.operations.flatMap((o) => ('projectKey' in o ? [o.projectKey] : 'issueKey' in o ? [o.issueKey] : [o.fromKey, o.toKey]))];
  await d.assertBrowses([...new Set(keys.map((k) => k.split('-')[0]))]);
  const seen = async (id: string) => { const dec = await getDecision(d.sql, id); return dec && (await d.canSee(dec)) ? dec : null; };
  const named = async (id: string) => { const dec = await seen(id); return dec ? `"${dec.title}"` : 'a decision you cannot see'; };
  const lines = [`Deal ${deal.id} (${deal.status}):`, ...deal.operations.map((o) => `- ${describeOp(o)}: ${o.rationale}`)];
  if (deal.forecastBefore && deal.forecastAfter)
    lines.push(`Expected slips: ${deal.forecastBefore.expectedSlips.toFixed(1)} → ${deal.forecastAfter.expectedSlips.toFixed(1)}`);
  if (deal.respects.length) lines.push(`Respects: ${(await Promise.all(deal.respects.map(named))).join(', ')}`);
  for (const o of deal.overrides) lines.push((await seen(o.decisionId)) ? `Overrides ${await named(o.decisionId)}: ${o.justification}` : 'Overrides a decision you cannot see.');
  lines.push(`Nothing changes in Jira until someone approves it: ${link(d)}`);
  return lines.join('\n');
}

export async function rovoWhyIsThis(p: { issueKey?: string }, d: RovoDeps): Promise<string> {
  const key = p.issueKey?.trim().toUpperCase();
  if (!key || !ISSUE.test(key)) return 'Which issue? Give me a key like PAY-12, or ask from the issue itself.';
  if (!(await d.resolver.exists({ type: 'jira-issue', key }).catch(() => false))) return `I can't open ${key}.`;
  const { decisions, reversals } = await whyForItem(key, d);
  if (!decisions.length && !reversals.length) return `No recorded team decision shapes ${key}.`;
  return [
    ...(decisions.length ? [`Decisions behind ${key}:`, ...decisions.map((x) => `- ${cite(d, x)}`)] : []),
    ...reversals.flatMap((r) => [`Warning: ${key} may reverse "${r.decision.title}". ${r.explanation}`, `- ${cite(d, r.decision)}`]),
    `Details: ${link(d)}`,
  ].join('\n');
}

export async function rovoListDecisions(p: { query?: string }, d: RovoDeps): Promise<string> {
  const q = p.query?.trim().toLowerCase() ?? '';
  const all = (await listDecisions(d.sql, { status: 'active' }))
    .filter((x) => !q || `${x.title} ${x.statement} ${x.rationale}`.toLowerCase().includes(q));
  const shown = (await visible(all, d.canSee)).slice(0, 10);
  if (!shown.length) return q ? `No recorded decisions match "${p.query}".` : 'No recorded decisions yet.';
  return [...shown.map((x) => `- ${cite(d, x)}`), link(d)].join('\n');
}

/** Dry run of the reversal check: judges only decisions the user can see and records nothing. */
export async function rovoCheckReversal(p: { text?: string; issueKey?: string }, d: RovoDeps): Promise<string> {
  const key = p.issueKey?.trim().toUpperCase();
  const text = p.text?.trim() || (key && ISSUE.test(key) ? await d.issueText(key) : '');
  if (!text) return 'Describe the change, or give me an issue key.';
  const active = await visible(await listDecisions(d.sql, { status: 'active' }), d.canSee);
  const candidates = rankCandidates(text, active);
  if (!candidates.length) return 'No: no recorded decision covers this.';
  const v = await judgeReversal(text, candidates, d);
  const hit = v.decisionId ? candidates.find((x) => x.id === v.decisionId) : undefined;
  if (!v.reverses || !hit) return `No: this doesn't reverse a recorded decision. ${v.explanation}`.trim();
  return `Yes: this would reverse "${hit.title}". ${v.explanation}\n- ${cite(d, hit)}`;
}
