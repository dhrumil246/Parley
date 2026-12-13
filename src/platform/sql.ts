export interface Sql { exec(query: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }> }

/** Portable DDL (MySQL-compatible for Forge SQL; also runs on SQLite for tests). JSON stored as TEXT. */
export const MIGRATIONS: string[] = [
  `CREATE TABLE IF NOT EXISTS decisions (
    id VARCHAR(64) PRIMARY KEY, title TEXT NOT NULL, statement TEXT NOT NULL, rationale TEXT NOT NULL,
    decided_by VARCHAR(128), decided_at VARCHAR(32) NOT NULL, status VARCHAR(16) NOT NULL,
    source_type VARCHAR(32) NOT NULL, source_key VARCHAR(128) NOT NULL, source_version VARCHAR(64) NOT NULL,
    confidence DOUBLE NOT NULL, supersedes_id VARCHAR(64), alternatives TEXT NOT NULL, affected_keys TEXT NOT NULL,
    evidence TEXT NOT NULL, UNIQUE (source_key, source_version))`,
  `CREATE TABLE IF NOT EXISTS summits (id VARCHAR(64) PRIMARY KEY, trig VARCHAR(16) NOT NULL, status VARCHAR(24) NOT NULL,
    agenda TEXT NOT NULL, created_at VARCHAR(32) NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS summit_turns (seq INTEGER PRIMARY KEY AUTO_INCREMENT, summit_id VARCHAR(64) NOT NULL, round INTEGER NOT NULL,
    speaker VARCHAR(128) NOT NULL, kind VARCHAR(16) NOT NULL, content TEXT NOT NULL, citations TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS deals (id VARCHAR(64) PRIMARY KEY, summit_id VARCHAR(64) NOT NULL, status VARCHAR(16) NOT NULL,
    body TEXT NOT NULL, updated_at VARCHAR(32) NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS reversals (id VARCHAR(64) PRIMARY KEY, item_key VARCHAR(128) NOT NULL, decision_id VARCHAR(64) NOT NULL,
    explanation TEXT NOT NULL, evidence TEXT NOT NULL, status VARCHAR(16) NOT NULL, created_at VARCHAR(32) NOT NULL)`,
];

export async function migrate(sql: Sql, dialect: 'mysql' | 'sqlite' = 'mysql'): Promise<void> {
  for (const m of MIGRATIONS) await sql.exec(dialect === 'sqlite' ? m.replace('INTEGER PRIMARY KEY AUTO_INCREMENT', 'INTEGER PRIMARY KEY AUTOINCREMENT') : m);
}
