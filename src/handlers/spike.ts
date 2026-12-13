// Day-1 platform spike: proves Forge LLMs, SQL, KVS, queues and Realtime work on this site. Removed before submission.
import { forgeLlm, MODEL_IDS } from '../platform/llm';
import { forgeSql, forgeMigrate } from '../platform/sql';
import { forgeKv } from '../platform/kvs';
import { forgeQueues } from '../platform/queue';
import { forgeRealtime } from '../platform/realtime';

async function attempt<T>(fn: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try { return { ok: true, value: await fn() }; } catch (e) { return { ok: false, error: String((e as Error)?.stack ?? e).slice(0, 800) }; }
}

export async function handler() {
  const results = {
    models: await attempt(async () => (await (await import('@forge/llm')).list()).models.map((m) => `${m.model} [${m.class}/${m.status}]`)),
    fast: await attempt(() => forgeLlm.complete({ tier: 'fast', system: 'Reply with exactly: pong', messages: [{ role: 'user', content: 'ping' }], maxTokens: 10 })),
    smart: await attempt(() => forgeLlm.complete({ tier: 'smart', system: 'Reply with exactly: pong', messages: [{ role: 'user', content: 'ping' }], maxTokens: 10 })),
    sql: await attempt(async () => {
      await forgeMigrate();
      await forgeSql.exec('DELETE FROM summits WHERE id = ?', ['spike']);
      await forgeSql.exec('INSERT INTO summits (id, trig, status, agenda, created_at) VALUES (?, ?, ?, ?, ?)', ['spike', 'manual', 'queued', '[]', new Date().toISOString()]);
      return (await forgeSql.exec('SELECT id, status FROM summits WHERE id = ?', ['spike'])).rows;
    }),
    kvs: await attempt(async () => { await forgeKv.set('spike', { at: Date.now() }); return forgeKv.get('spike'); }),
    consumerLastRun: await attempt(() => forgeKv.get('spike:consumer')),
    queue: await attempt(() => forgeQueues.push('summit-round', { spike: true, at: Date.now() })),
    modelIds: MODEL_IDS,
  };
  return { statusCode: 200, headers: { 'Content-Type': ['application/json'] }, body: JSON.stringify(results, null, 2) };
}

export async function consumer(event: { body?: unknown }) {
  await forgeKv.set('spike:consumer', { at: new Date().toISOString(), body: event?.body ?? null });
  await forgeRealtime.publish('spike', { at: Date.now() });
}
