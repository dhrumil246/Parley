import { randomUUID } from 'node:crypto';
import type { Sql } from '../platform/sql';
import type { Conflict, Turn } from '../core/types';

export type SummitStatus = 'queued' | 'running' | 'done' | 'failed' | 'budget_exhausted' | 'no_conflicts';
export interface SummitRecord { id: string; trigger: 'manual' | 'scheduled'; status: SummitStatus; agenda: Conflict[]; createdAt: string }

const fromRow = (r: Record<string, any>): SummitRecord =>
  ({ id: r.id, trigger: r.trig, status: r.status, agenda: JSON.parse(r.agenda), createdAt: r.created_at });

export async function createSummit(sql: Sql, s: Omit<SummitRecord, 'id' | 'createdAt'>): Promise<SummitRecord> {
  const rec: SummitRecord = { ...s, id: randomUUID(), createdAt: new Date().toISOString() };
  await sql.exec('INSERT INTO summits (id, trig, status, agenda, created_at) VALUES (?, ?, ?, ?, ?)',
    [rec.id, rec.trigger, rec.status, JSON.stringify(rec.agenda), rec.createdAt]);
  return rec;
}

export async function getSummit(sql: Sql, id: string): Promise<SummitRecord | null> {
  const { rows } = await sql.exec('SELECT * FROM summits WHERE id = ?', [id]);
  return rows[0] ? fromRow(rows[0]) : null;
}

export async function updateSummitStatus(sql: Sql, id: string, status: SummitStatus): Promise<void> {
  await sql.exec('UPDATE summits SET status = ? WHERE id = ?', [status, id]);
}

export async function appendTurn(sql: Sql, t: Turn): Promise<void> {
  await sql.exec('INSERT INTO summit_turns (summit_id, round, speaker, kind, content, citations) VALUES (?, ?, ?, ?, ?, ?)',
    [t.summitId, t.round, t.speaker, t.kind, t.content, JSON.stringify(t.citations)]);
}

export async function listTurns(sql: Sql, summitId: string): Promise<Turn[]> {
  const { rows } = await sql.exec('SELECT * FROM summit_turns WHERE summit_id = ? ORDER BY round, seq', [summitId]);
  return rows.map((r: any) => ({ summitId: r.summit_id, round: Number(r.round), speaker: r.speaker, kind: r.kind, content: r.content, citations: JSON.parse(r.citations) }));
}

export async function listSummits(sql: Sql, limit: number): Promise<SummitRecord[]> {
  // Forge SQL won't bind LIMIT; inline it as a clamped integer so nothing but digits reaches the query.
  const n = Math.min(100, Math.max(1, Math.floor(Number(limit)) || 20));
  const { rows } = await sql.exec(`SELECT * FROM summits ORDER BY created_at DESC LIMIT ${n}`);
  return rows.map(fromRow);
}
