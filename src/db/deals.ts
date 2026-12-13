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

const CLAIM_TTL_MS = 10 * 60_000;

/**
 * Atomic claim: one conditional UPDATE moves the deal to 'applying:<token>'; only the caller that reads its own token back
 * owns the deal. The status column is VARCHAR(16), so the token is cut to 7 characters ('applying:' + 7 = 16): Forge SQL
 * truncates longer values silently, which made every read-back miss. A claim older than 10 minutes (or untimed, from
 * before claims were timed) is treated as abandoned and can be taken over.
 */
export async function claimDeal(sql: Sql, id: string, token: string, now: Date = new Date()): Promise<boolean> {
  const status = `applying:${token.slice(0, 7)}`;
  const stale = new Date(now.getTime() - CLAIM_TTL_MS).toISOString();
  await sql.exec(`UPDATE deals SET status = ?, claimed_at = ? WHERE id = ? AND (status IN ('proposed', 'contested')
    OR (status LIKE 'applying:%' AND (claimed_at IS NULL OR claimed_at < ?)))`, [status, now.toISOString(), id, stale]);
  const { rows } = await sql.exec('SELECT id FROM deals WHERE id = ? AND status = ?', [id, status]);
  return rows.length === 1;
}

export async function releaseDeal(sql: Sql, d: Deal): Promise<void> {
  await sql.exec('UPDATE deals SET status = ?, claimed_at = NULL WHERE id = ? AND status LIKE ?', [d.status, d.id, 'applying:%']);
}
