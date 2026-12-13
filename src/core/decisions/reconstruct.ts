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
}): Promise<EvidencePacket> {
  const items: EvidenceItem[] = [];
  if (e.source.type === 'jira-issue') {
    const issue = await deps.jira.get<any>(`/rest/api/3/issue/${encodeURIComponent(e.source.key)}?fields=summary,description,comment,issuelinks`);
    const comments = (issue.fields.comment?.comments ?? []).map((c: any) => adfToText(c.body)).filter(Boolean);
    items.push({ ref: e.source, title: issue.fields.summary,
      text: [adfToText(issue.fields.description), comments.length ? `Comments:\n${comments.join('\n')}` : ''].filter(Boolean).join('\n\n') });
    for (const l of issue.fields.issuelinks ?? []) {
      const other = l.outwardIssue ?? l.inwardIssue;
      if (other) items.push({ ref: { type: 'jira-issue', key: other.key }, title: other.fields?.summary ?? other.key, text: '' });
    }
  } else if (e.source.type === 'confluence-page') {
    const page = await deps.confluence.get<any>(`/wiki/api/v2/pages/${encodeURIComponent(e.source.key)}?body-format=storage`);
    items.push({ ref: e.source, title: page.title, text: stripHtml(page.body?.storage?.value ?? '') });
  }
  if (deps.twg) {
    const r = await deps.twg(e.source);
    if (r.status === 'ok') for (const i of r.data) if (!items.some((x) => x.ref.key === i.ref.key)) items.push(i);
  }
  return { event: e, items };
}

export async function reconstructDecision(p: EvidencePacket, deps: { llm: Llm; budget: Budget; resolver: CitationResolver; newId: () => string }): Promise<Decision | null> {
  const text = packetText(p);
  const cls = await completeJson(deps.llm, { tier: 'fast', system: CLASSIFY_SYSTEM, messages: [{ role: 'user', content: text }], maxTokens: 200 }, ClassifySchema, deps.budget);
  if (!cls?.isDecision) return null;

  const draft = await completeJson(deps.llm, { tier: 'smart', system: RECONSTRUCT_SYSTEM, messages: [{ role: 'user', content: text }], maxTokens: 1200 }, DecisionDraftSchema, deps.budget);
  if (!draft) return null;

  const { valid } = await verifyCitations(draft.evidence, deps.resolver);
  return {
    id: deps.newId(), title: draft.title, statement: draft.statement, rationale: draft.rationale,
    decidedBy: draft.decidedBy, decidedAt: draft.decidedAt, status: valid.length ? 'active' : 'unverified',
    sourceRef: p.event.source, sourceVersion: p.event.version, confidence: draft.confidence, supersedesId: null,
    alternativesRejected: draft.alternativesRejected,
    affectedKeys: [...new Set([p.event.source.key, ...extractIssueKeys(`${draft.title} ${draft.statement}`)])],
    evidence: valid,
  };
}
