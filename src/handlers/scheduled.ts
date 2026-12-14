import type { Kv } from '../platform/kvs';
import type { Conflict, Settings } from '../core/types';

/** Date and hour at `now` in an IANA time zone; an unknown zone falls back to UTC. */
export function localClock(now: Date, timeZone: string): { date: string; hour: number } {
  const fmt = (tz: string) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
    .formatToParts(now).reduce<Record<string, string>>((a, p) => ({ ...a, [p.type]: p.value }), {});
  let p: Record<string, string>;
  try { p = fmt(timeZone); } catch { p = fmt('UTC'); }
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}

/**
 * Hourly tick: holds one scheduled summit per site-local day, in the 02:00 hour. KV `nightly:{date}` dedupes.
 * ponytail: get-then-set is not atomic; two ticks in the same second could both start. Forge fires one hourly tick, so fine.
 */
export async function nightlyTick(deps: {
  kv: Kv; settings: Pick<Settings, 'nightlySummit' | 'killSwitch'>;
  clock: () => Promise<{ date: string; hour: number }>;
  start: () => Promise<{ summitId: string; conflicts: Conflict[] }>;
}): Promise<'off' | 'not-now' | 'done-today' | 'started'> {
  if (!deps.settings.nightlySummit || deps.settings.killSwitch) return 'off';
  const { date, hour } = await deps.clock();
  if (hour !== 2) return 'not-now';
  const key = `nightly:${date}`;
  if (await deps.kv.get(key)) return 'done-today';
  await deps.kv.set(key, true);
  await deps.start();
  return 'started';
}
