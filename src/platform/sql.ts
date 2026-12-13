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
  // v006: claims expire, so a crash mid-approval can't lock a deal forever.
  `ALTER TABLE deals ADD COLUMN claimed_at VARCHAR(32)`,
];

export async function migrate(sql: Sql, dialect: 'mysql' | 'sqlite' = 'mysql'): Promise<void> {
  for (const m of MIGRATIONS) await sql.exec(dialect === 'sqlite' ? sqliteDdl(m) : m);
}

/**
 * SQLite ignores VARCHAR lengths, while Forge SQL truncates silently on overflow: a value that's too long passes tests
 * and corrupts data in production. Tests add a CHECK per VARCHAR column so overflow fails loudly instead.
 */
function sqliteDdl(m: string): string {
  return m.replace('INTEGER PRIMARY KEY AUTO_INCREMENT', 'INTEGER PRIMARY KEY AUTOINCREMENT')
    .replace(/(\w+) VARCHAR\((\d+)\)/g, (_, col, n) => `${col} VARCHAR(${n}) CHECK (${col} IS NULL OR length(${col}) <= ${n})`);
}

export const forgeSql: Sql = {
  async exec(query, params = []) {
    const { sql } = await import('@forge/sql');
    const stmt = sql.prepare<Record<string, unknown>>(query);
    const res = await (params.length ? stmt.bindParams(...(params as never[])) : stmt).execute();
    const rows = (res as { rows?: unknown }).rows;
    return { rows: Array.isArray(rows) ? (rows as Record<string, unknown>[]) : [] };
  },
};

/** Forge SQL only accepts DDL through its migration runner; each statement runs once per install, by name. */
export async function forgeMigrate(): Promise<string[]> {
  const { migrationRunner } = await import('@forge/sql');
  let runner = migrationRunner;
  MIGRATIONS.forEach((m, i) => { runner = runner.enqueue(`v${String(i + 1).padStart(3, '0')}`, m); });
  return runner.run();
}
