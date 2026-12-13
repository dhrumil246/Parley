export interface Kv {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
}

export const forgeKv: Kv = {
  async get<T>(key: string) { const { kvs } = await import('@forge/kvs'); return (await kvs.get<T>(key)) as T | undefined; },
  async set(key: string, value: unknown) { const { kvs } = await import('@forge/kvs'); await kvs.set(key, value as never); },
};
