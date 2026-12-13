import type { Sql } from '../platform/sql';
import type { Deal } from '../core/types';

export async function saveDeal(sql: Sql, d: Deal): Promise<void> {
  // ponytail: delete+insert upsert keeps SQL portable across MySQL/SQLite; not atomic, single writer per deal in practice.
  await sql.exec('DELETE FROM deals WHERE id = ?', [d.id]);
  await sql.exec('INSERT INTO deals (id, summit_id, status, body, updated_at) VALUES (?, ?, ?, ?, ?)',
    [d.id, d.summitId, d.status, JSON.stringify(d), new Date().toISOString()]);
}

export async function getDeal(sql: Sql, id: string): Promise<Deal | null> {
  const { rows } = await sql.exec('SELECT body FROM deals WHERE id = ?', [id]);
  return rows[0] ? (JSON.parse(rows[0].body as string) as Deal) : null;
}

export async function pendingDeals(sql: Sql): Promise<Deal[]> {
  const { rows } = await sql.exec("SELECT body FROM deals WHERE status IN ('proposed', 'contested') ORDER BY updated_at DESC");
  return rows.map((r) => JSON.parse(r.body as string) as Deal);
}

export async function dealForSummit(sql: Sql, summitId: string): Promise<Deal | null> {
  const { rows } = await sql.exec('SELECT body FROM deals WHERE summit_id = ? ORDER BY updated_at DESC LIMIT 1', [summitId]);
  return rows[0] ? (JSON.parse(rows[0].body as string) as Deal) : null;
}
