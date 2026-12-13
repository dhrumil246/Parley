export interface LlmRequest {
  tier: 'fast' | 'smart';
  system: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  maxTokens: number;
}
export interface LlmResponse { text: string; inputTokens: number; outputTokens: number }
export interface Llm { complete(req: LlmRequest): Promise<LlmResponse> }

/** Forge model ids, verified by the Day-1 spike (docs/spikes.md). Overwritten there if `list()` shows newer ones. */
export const MODEL_IDS: { fast: string; smart: string } = {
  fast: 'claude-haiku-5-5',
  smart: 'claude-sonnet-5-5',
};

export const forgeLlm: Llm = {
  async complete(req) {
    const { chat } = await import('@forge/llm');
    const res = await chat({
      model: MODEL_IDS[req.tier],
      max_completion_tokens: req.maxTokens,
      messages: [{ role: 'system', content: req.system }, ...req.messages],
    });
    const msg = res.choices?.[0]?.message;
    const text = typeof msg?.content === 'string' ? msg.content : (msg?.content ?? []).map((p) => p.text).join('');
    return { text, inputTokens: res.usage?.input_tokens ?? 0, outputTokens: res.usage?.output_tokens ?? 0 };
  },
};
