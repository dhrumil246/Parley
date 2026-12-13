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
