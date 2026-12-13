import type { Kv } from '../platform/kvs';
import { DEFAULT_SETTINGS, type Settings } from '../core/types';

export async function getSettings(kv: Kv): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...((await kv.get<Partial<Settings>>('settings')) ?? {}) };
}
export async function saveSettings(kv: Kv, s: Settings): Promise<void> { await kv.set('settings', s); }
