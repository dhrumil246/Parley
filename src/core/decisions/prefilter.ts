import type { EvidenceRef } from '../types';

export interface ChangeEvent {
  source: EvidenceRef; version: string; projectOrSpace: string; title: string;
  changedFields: { field: string; from: string | null; to: string | null }[];
  newComment?: string; bodyText?: string; created?: boolean;
}

const DECISION_WORDS = /\b(we decided|decision|agreed|going with|won't|will not|instead of|deprecat|remove|drop)\w*/i;
const DECISION_TITLE = /\b(ADR|decision|RFC)\b/i;
const CLOSING_STATUS = /^(done|won't do|wont do|declined|rejected)$/i;

/** Cheap deterministic gate run before any LLM call. */
export function prefilter(e: ChangeEvent): boolean {
  if (e.source.type === 'confluence-page') return DECISION_TITLE.test(e.title) || DECISION_WORDS.test(e.bodyText ?? '');
  for (const f of e.changedFields) {
    const field = f.field.toLowerCase();
    if (field === 'status' && CLOSING_STATUS.test(f.to ?? '') && e.newComment) return true;
    if (field === 'priority' || field === 'fix version' || field === 'fixversions') return true;
  }
  return DECISION_WORDS.test(e.newComment ?? '');
}
