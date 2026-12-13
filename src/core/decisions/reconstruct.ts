import type { Decision, EvidenceRef } from '../types';
import type { Llm } from '../../platform/llm';
import type { JiraClient } from '../../platform/jira';
import type { ConfluenceClient } from '../../platform/confluence';
import type { TwgResult } from '../../platform/twg';
import type { Budget } from '../budget';
import { completeJson } from '../llmJson';
import { verifyCitations, extractIssueKeys, type CitationResolver } from '../citations';
import { ClassifySchema, DecisionDraftSchema } from '../schemas';
import { CLASSIFY_SYSTEM, RECONSTRUCT_SYSTEM, packetText } from './prompts';
import type { ChangeEvent } from './prefilter';

export type { ChangeEvent } from './prefilter';
export interface EvidenceItem { ref: EvidenceRef; title: string; text: string }
export interface EvidencePacket { event: ChangeEvent; items: EvidenceItem[] }

export function adfToText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const n = node as { type?: string; text?: string; content?: unknown[] };
  if (n.type === 'text') return n.text ?? '';
  const parts = (n.content ?? []).map(adfToText);
  return n.type === 'doc' ? parts.join('\n') : parts.join('');
}

const stripHtml = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

export async function buildPacket(e: ChangeEvent, deps: {
  jira: JiraClient; confluence: ConfluenceClient; twg?: (ref: EvidenceRef) => Promise<TwgResult<EvidenceItem>>;
  /** Linked issues outside these projects are left out, so restricted content never reaches a decision others can read. */
  allowedProjects: string[];
}): Promise<EvidencePacket> {
  const allowed = (key: string) => deps.allowedProjects.includes(key.split('-')[0]);
  const items: EvidenceItem[] = [];
  if (e.source.type === 'jira-issue') {
    const issue = await deps.jira.get<any>(`/rest/api/3/issue/${encodeURIComponent(e.source.key)}?fields=summary,description,comment,issuelinks`);
    const comments = (issue.fields.comment?.comments ?? []).map((c: any) => adfToText(c.body)).filter(Boolean);
    items.push({ ref: e.source, title: issue.fields.summary,
      text: [adfToText(issue.fields.description), comments.length ? `Comments:\n${comments.join('\n')}` : ''].filter(Boolean).join('\n\n') });
    for (const l of issue.fields.issuelinks ?? []) {
      const other = l.outwardIssue ?? l.inwardIssue;
      if (other && allowed(other.key)) items.push({ ref: { type: 'jira-issue', key: other.key }, title: other.fields?.summary ?? other.key, text: '' });
    }
  } else if (e.source.type === 'confluence-page') {
    const page = await deps.confluence.get<any>(`/wiki/api/v2/pages/${encodeURIComponent(e.source.key)}?body-format=storage`);
    items.push({ ref: e.source, title: page.title, text: stripHtml(page.body?.storage?.value ?? '') });
  }
  if (deps.twg) {
    const r = await deps.twg(e.source);
    if (r.status === 'ok') for (const i of r.data) {
      if (i.ref.type === 'jira-issue' && !allowed(i.ref.key)) continue;
      if (!items.some((x) => x.ref.key === i.ref.key)) items.push(i);
    }
  }
  return { event: e, items };
}

/** Source key + statement keys that also occur in the packet — model free text alone can't attach a decision to an issue. */
function affectedKeysFor(p: EvidencePacket, statement: string): string[] {
  const inPacket = new Set([...p.items.map((i) => i.ref.key), ...extractIssueKeys(packetText(p))]);
  return [...new Set([p.event.source.key, ...extractIssueKeys(statement).filter((k) => inPacket.has(k))])];
}

export async function reconstructDecision(p: EvidencePacket, deps: { llm: Llm; budget: Budget; resolver: CitationResolver; newId: () => string }): Promise<Decision | null> {
  const text = packetText(p);
  const cls = await completeJson(deps.llm, { tier: 'fast', system: CLASSIFY_SYSTEM, messages: [{ role: 'user', content: text }], maxTokens: 200 }, ClassifySchema, deps.budget);
  if (!cls?.isDecision) return null;

  const draft = await completeJson(deps.llm, { tier: 'smart', system: RECONSTRUCT_SYSTEM, messages: [{ role: 'user', content: text }], maxTokens: 1200 }, DecisionDraftSchema, deps.budget);
  if (!draft) return null;

  // Issues the reasoning names count as evidence only if the packet really contains them.
  const inPacket = new Set([...p.items.map((i) => i.ref.key), ...extractIssueKeys(packetText(p))]);
  const cited = new Set(draft.evidence.map((e) => e.key));
  const named = extractIssueKeys(`${draft.rationale} ${draft.statement}`).filter((k) => inPacket.has(k) && !cited.has(k))
    .map((key) => ({ type: 'jira-issue' as const, key }));
  const checked = (await verifyCitations([...draft.evidence, ...named], deps.resolver)).valid;
  const valid = checked.map((e) => {
    const title = e.type === 'confluence-page' ? p.items.find((i) => i.ref.key === e.key)?.title : undefined;
    return title ? { ...e, title } : e;
  });
  return {
    id: deps.newId(), title: draft.title, statement: draft.statement, rationale: draft.rationale,
    decidedBy: draft.decidedBy, decidedAt: draft.decidedAt, status: valid.length ? 'active' : 'unverified',
    sourceRef: p.event.source, sourceVersion: p.event.version, confidence: draft.confidence, supersedesId: null,
    alternativesRejected: draft.alternativesRejected,
    affectedKeys: affectedKeysFor(p, `${draft.title} ${draft.statement}`),
    evidence: valid,
  };
}
