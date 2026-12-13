import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { completeJson } from '../llmJson';
import { Budget } from '../budget';
import { FakeLlm, MemoryKv } from '../../test/fakes';

const schema = z.object({ a: z.number() });
const req = { tier: 'fast' as const, system: 's', messages: [{ role: 'user' as const, content: 'q' }], maxTokens: 50 };
const budget = (kv = new MemoryKv()) => new Budget(kv, { dailyTokenCap: 1_000_000, killSwitch: false });

describe('completeJson', () => {
  it('parses valid JSON matching schema', async () => {
    expect(await completeJson(new FakeLlm(['{"a":1}']), req, schema, budget())).toEqual({ a: 1 });
  });
  it('extracts JSON from a fenced ```json block', async () => {
    expect(await completeJson(new FakeLlm(['Sure:\n```json\n{"a":2}\n```']), req, schema, budget())).toEqual({ a: 2 });
  });
  it('retries once on invalid JSON then succeeds', async () => {
    const llm = new FakeLlm(['oops', '{"a":1}']);
    expect(await completeJson(llm, req, schema, budget())).toEqual({ a: 1 });
    expect(llm.calls.length).toBe(2);
    expect(llm.calls[1].messages.at(-1)?.content).toMatch(/invalid/i);
  });
  it('retries once on schema mismatch', async () => {
    expect(await completeJson(new FakeLlm(['{"a":"x"}', '{"a":3}']), req, schema, budget())).toEqual({ a: 3 });
  });
  it('returns null after second failure, never throws', async () => {
    expect(await completeJson(new FakeLlm(['oops', 'nope']), req, schema, budget())).toBeNull();
  });
  it('charges budget for input+output tokens of every call', async () => {
    const b = budget();
    await completeJson(new FakeLlm(['oops', '{"a":1}']), req, schema, b);
    expect(await b.remainingToday()).toBe(1_000_000 - 220);
  });
});
