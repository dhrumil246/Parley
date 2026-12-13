import type { Sql } from '../platform/sql';
import type { Decision, DecisionStatus } from '../core/types';

const COLS = 'id, title, statement, rationale, decided_by, decided_at, status, source_type, source_key, source_version, confidence, supersedes_id, alternatives, affected_keys, evidence';

const toRow = (d: Decision) => [d.id, d.title, d.statement, d.rationale, d.decidedBy, d.decidedAt, d.status, d.sourceRef.type, d.sourceRef.key,
  d.sourceVersion, d.confidence, d.supersedesId, JSON.stringify(d.alternativesRejected), JSON.stringify(d.affectedKeys), JSON.stringify(d.evidence)];

const fromRow = (r: Record<string, any>): Decision => ({
  id: r.id, title: r.title, statement: r.statement, rationale: r.rationale, decidedBy: r.decided_by ?? null, decidedAt: r.decided_at,
  status: r.status, sourceRef: { type: r.source_type, key: r.source_key }, sourceVersion: r.source_version, confidence: Number(r.confidence),
  supersedesId: r.supersedes_id ?? null, alternativesRejected: JSON.parse(r.alternatives), affectedKeys: JSON.parse(r.affected_keys), evidence: JSON.parse(r.evidence),
});

const isDuplicate = (e: unknown) => /unique|duplicate/i.test(String((e as Error)?.message ?? e));

export async function upsertDecision(sql: Sql, d: Decision): Promise<'inserted' | 'duplicate'> {
  const { rows } = await sql.exec('SELECT id FROM decisions WHERE source_key = ? AND source_version = ?', [d.sourceRef.key, d.sourceVersion]);
  if (rows.length) return 'duplicate';
  try {
    await sql.exec(`INSERT INTO decisions (${COLS}) VALUES (${COLS.split(',').map(() => '?').join(', ')})`, toRow(d));
    return 'inserted';
  } catch (e) {
    if (isDuplicate(e)) return 'duplicate'; // concurrent delivery of the same event
    throw e;
  }
}

// ponytail: affected-key filter is a LIKE over the JSON text; fine for hundreds of decisions, add a join table beyond that.
export async function listDecisions(sql: Sql, f: { status?: DecisionStatus; affectedKey?: string } = {}): Promise<Decision[]> {
  const where: string[] = [], params: unknown[] = [];
  if (f.status) { where.push('status = ?'); params.push(f.status); }
  if (f.affectedKey) { where.push('affected_keys LIKE ?'); params.push(`%"${f.affectedKey}"%`); }
  const { rows } = await sql.exec(`SELECT ${COLS} FROM decisions${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY decided_at DESC`, params);
  return rows.map(fromRow);
}

export async function getDecision(sql: Sql, id: string): Promise<Decision | null> {
  const { rows } = await sql.exec(`SELECT ${COLS} FROM decisions WHERE id = ?`, [id]);
  return rows[0] ? fromRow(rows[0]) : null;
}

export async function supersede(sql: Sql, oldId: string, _newId: string): Promise<void> {
  await sql.exec("UPDATE decisions SET status = 'superseded' WHERE id = ?", [oldId]);
}
