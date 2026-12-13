import { randomUUID } from 'node:crypto';
import type { Sql } from '../platform/sql';
import type { Decision, EvidenceRef } from '../core/types';
import { getDecision, supersede, upsertDecision } from './decisions';

export type ReversalStatus = 'open' | 'overridden' | 'reconsidered';
export interface Reversal { id: string; itemKey: string; decisionId: string; explanation: string; evidence: EvidenceRef[]; status: ReversalStatus; createdAt: string }

const fromRow = (r: Record<string, any>): Reversal => ({ id: r.id, itemKey: r.item_key, decisionId: r.decision_id, explanation: r.explanation,
  evidence: JSON.parse(r.evidence), status: r.status, createdAt: r.created_at });

export async function createReversal(sql: Sql, r: Pick<Reversal, 'itemKey' | 'decisionId' | 'explanation' | 'evidence'>): Promise<Reversal> {
  const rec: Reversal = { ...r, id: randomUUID(), status: 'open', createdAt: new Date().toISOString() };
  await sql.exec('INSERT INTO reversals (id, item_key, decision_id, explanation, evidence, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [rec.id, rec.itemKey, rec.decisionId, rec.explanation, JSON.stringify(rec.evidence), rec.status, rec.createdAt]);
  return rec;
}

export async function getReversal(sql: Sql, id: string): Promise<Reversal | null> {
  const { rows } = await sql.exec('SELECT * FROM reversals WHERE id = ?', [id]);
  return rows[0] ? fromRow(rows[0]) : null;
}

export async function reversalsForItem(sql: Sql, itemKey: string): Promise<Reversal[]> {
  const { rows } = await sql.exec('SELECT * FROM reversals WHERE item_key = ? ORDER BY created_at DESC', [itemKey]);
  return rows.map(fromRow);
}

export async function setReversalStatus(sql: Sql, id: string, status: ReversalStatus): Promise<void> {
  await sql.exec('UPDATE reversals SET status = ? WHERE id = ?', [status, id]);
}

/** Records the override as a new decision that supersedes the reversed one, citing the item and the old decision. */
export async function overrideReversal(sql: Sql, reversalId: string, justification: string, deps: { newId: () => string; decidedBy: string | null }): Promise<Decision> {
  if (justification.trim().length < 20) throw new Error('Override justification must be at least 20 characters.');
  const r = await getReversal(sql, reversalId);
  if (!r) throw new Error('Reversal not found');
  const old = await getDecision(sql, r.decisionId);
  if (!old) throw new Error('Decision not found');
  const nd: Decision = {
    id: deps.newId(), title: `Override: ${old.title}`, statement: justification.trim(), rationale: `Overrides "${old.title}" for ${r.itemKey}.`,
    decidedBy: deps.decidedBy, decidedAt: new Date().toISOString().slice(0, 10), status: 'active',
    sourceRef: { type: 'jira-issue', key: r.itemKey }, sourceVersion: `override:${r.id}`, confidence: 1, supersedesId: old.id,
    alternativesRejected: [old.statement], affectedKeys: [...new Set([...old.affectedKeys, r.itemKey])],
    evidence: [{ type: 'jira-issue', key: r.itemKey }, { type: 'decision', key: old.id }],
  };
  await upsertDecision(sql, nd);
  await supersede(sql, old.id, nd.id);
  await setReversalStatus(sql, r.id, 'overridden');
  return nd;
}
