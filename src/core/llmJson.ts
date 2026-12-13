import type { z } from 'zod';
import type { Llm, LlmRequest } from '../platform/llm';
import type { Budget } from './budget';

function parse<T>(text: string, schema: z.ZodType<T>): { ok: true; value: T } | { ok: false; error: string } {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced ? fenced[1] : text.slice(Math.max(0, text.search(/[[{]/)));
  let json: unknown;
  try { json = JSON.parse(raw.trim()); } catch (e) { return { ok: false, error: `invalid JSON: ${(e as Error).message}` }; }
  const r = schema.safeParse(json);
  return r.success ? { ok: true, value: r.data } : { ok: false, error: `invalid shape: ${r.error.message}` };
}

/** One call, one retry with the parse error fed back, then null. Never throws except BudgetExhausted. */
export async function completeJson<T>(llm: Llm, req: LlmRequest, schema: z.ZodType<T>, budget: Budget): Promise<T | null> {
  let messages = req.messages;
  for (let attempt = 0; attempt < 2; attempt++) {
    await budget.assertAvailable();
    const res = await llm.complete({ ...req, messages });
    await budget.charge(res.inputTokens + res.outputTokens);
    const p = parse(res.text, schema);
    if (p.ok) return p.value;
    // Field paths and messages only: never model output, which may quote issue content.
    console.warn(`parley llm json attempt ${attempt + 1} rejected: ${p.error.startsWith("invalid JSON") ? "invalid JSON" : p.error.slice(0, 500)}`);
    messages = [...messages, { role: 'assistant', content: res.text },
      { role: 'user', content: `Your reply was ${p.error}. Reply with only valid JSON matching the requested shape.` }];
  }
  return null;
}
