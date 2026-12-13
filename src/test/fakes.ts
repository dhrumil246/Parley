import type { Llm, LlmRequest, LlmResponse } from '../platform/llm';
import type { Kv } from '../platform/kvs';

export class FakeLlm implements Llm {
  calls: LlmRequest[] = [];
  constructor(private replies: (string | ((req: LlmRequest) => string))[]) {}
  async complete(req: LlmRequest): Promise<LlmResponse> {
    this.calls.push(req);
    const r = this.replies.shift();
    if (r === undefined) throw new Error('FakeLlm: no reply left');
    const text = typeof r === 'function' ? r(req) : r;
    return { text, inputTokens: 100, outputTokens: 10 };
  }
}

export class MemoryKv implements Kv {
  data = new Map<string, unknown>();
  async get<T>(key: string) { return this.data.get(key) as T | undefined; }
  async set(key: string, value: unknown) { this.data.set(key, value); }
}

import Database from 'better-sqlite3';
import { migrate, type Sql } from '../platform/sql';

/** In-memory SQLite behind the Sql interface (dev/test only). */
export async function memorySql(): Promise<Sql> {
  const db = new Database(':memory:');
  const sql: Sql = {
    async exec(q, params = []) {
      // Forge SQL (TiDB) rejects bound LIMIT/OFFSET values: "Incorrect arguments to LIMIT". Fail the same way here.
      if (/\b(LIMIT|OFFSET)\s+\?/i.test(q)) throw new Error('Incorrect arguments to LIMIT (Forge SQL does not bind LIMIT/OFFSET)');
      const stmt = db.prepare(q);
      return stmt.reader ? { rows: stmt.all(...(params as unknown[])) as Record<string, unknown>[] } : (stmt.run(...(params as unknown[])), { rows: [] });
    },
  };
  await migrate(sql, 'sqlite');
  return sql;
}
