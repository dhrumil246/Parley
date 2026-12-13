export interface LlmRequest {
  tier: 'fast' | 'smart';
  system: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  maxTokens: number;
}
export interface LlmResponse { text: string; inputTokens: number; outputTokens: number }
export interface Llm { complete(req: LlmRequest): Promise<LlmResponse> }
