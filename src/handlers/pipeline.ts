import type { Settings } from '../core/types';
import type { Llm } from '../platform/llm';
import type { Sql } from '../platform/sql';
import type { JiraClient } from '../platform/jira';
import type { ConfluenceClient } from '../platform/confluence';
import type { CitationResolver } from '../core/citations';
import type { Budget } from '../core/budget';
import { prefilter, type ChangeEvent } from '../core/decisions/prefilter';
import { buildPacket, reconstructDecision } from '../core/decisions/reconstruct';
import { rankCandidates, judgeReversal, reversalComment } from '../core/decisions/reversal';
import { listDecisions, upsertDecision } from '../db/decisions';
import { createReversal, reversalsForItem } from '../db/reversals';

export interface PipelineDeps {
  sql: Sql; jira: JiraClient; confluence: ConfluenceClient; llm: Llm; budget: Budget; resolver: CitationResolver;
  settings: Settings; appUrl: string; newId: () => string;
}

/** One change: maybe record a decision, then check whether the item reverses an active decision. */
export async function processChange(c: ChangeEvent & { created?: boolean }, deps: PipelineDeps, opts: { checkReversal?: boolean } = {}): Promise<{ decision?: 'inserted' | 'duplicate'; reversal: boolean }> {
  const packet = await buildPacket(c, { jira: deps.jira, confluence: deps.confluence, allowedProjects: deps.settings.enabledProjects });
  const out: { decision?: 'inserted' | 'duplicate'; reversal: boolean } = { reversal: false };

  if (!c.created && prefilter(c)) {
    const d = await reconstructDecision(packet, { llm: deps.llm, budget: deps.budget, resolver: deps.resolver, newId: deps.newId });
    if (d) out.decision = await upsertDecision(deps.sql, d);
  }

  if (c.source.type !== 'jira-issue' || opts.checkReversal === false) return out;
  const active = (await listDecisions(deps.sql, { status: 'active' })).filter((d) => d.sourceRef.key !== c.source.key && !d.affectedKeys.includes(c.source.key));
  const itemText = [c.title, ...packet.items.filter((i) => i.ref.key === c.source.key).map((i) => i.text)].join('\n');
  const candidates = rankCandidates(itemText, active);
  const v = await judgeReversal(itemText, candidates, { llm: deps.llm, budget: deps.budget, resolver: deps.resolver });
  if (!v.reverses || !v.decisionId) return out;

  const existing = await reversalsForItem(deps.sql, c.source.key);
  if (existing.some((r) => r.decisionId === v.decisionId && r.status === 'open')) return { ...out, reversal: true };
  await createReversal(deps.sql, { itemKey: c.source.key, decisionId: v.decisionId, explanation: v.explanation, evidence: v.evidence });
  out.reversal = true;

  if (deps.settings.commentProjects.includes(c.projectOrSpace)) {
    const body = { type: 'doc', version: 1, content: reversalComment(deps.appUrl).split('\n').map((line) =>
      line ? { type: 'paragraph', content: [{ type: 'text', text: line }] } : { type: 'paragraph', content: [] }) };
    await deps.jira.post(`/rest/api/3/issue/${encodeURIComponent(c.source.key)}/comment`, { body });
  }
  return out;
}
