import { describe, it, expect } from 'vitest';
import { nightlyTick, localClock } from '../scheduled';
import { MemoryKv, memorySql } from '../../test/fakes';
import { DEFAULT_SETTINGS } from '../../core/types';

const conflict = { id: 'c', kind: 'dependency' as const, teamIds: [], bucketIds: [], description: 'x', evidence: [] };

async function setup(nightlySummit: boolean, hour: number, conflicts = [conflict]) {
  const kv = new MemoryKv(), sql = await memorySql(), starts: string[] = [];
  const deps = {
    kv, settings: { ...DEFAULT_SETTINGS, nightlySummit },
    clock: async () => ({ date: '2026-12-15', hour }),
    start: async () => { starts.push('s'); return { summitId: `S-${starts.length}`, conflicts }; },
  };
  return { deps, starts, sql };
}

describe('nightlyTick', () => {
  it('does nothing when nightly summits are off', async () => {
    const { deps, starts } = await setup(false, 2);
    expect(await nightlyTick(deps)).toBe('off');
    expect(starts).toHaveLength(0);
  });
  it('does nothing outside 02:00–03:00 site time', async () => {
    const { deps, starts } = await setup(true, 14);
    expect(await nightlyTick(deps)).toBe('not-now');
    expect(starts).toHaveLength(0);
  });
  it('starts one scheduled summit inside the window, once per day', async () => {
    const { deps, starts } = await setup(true, 2);
    expect(await nightlyTick(deps)).toBe('started');
    expect(await nightlyTick(deps)).toBe('done-today');
    expect(starts).toHaveLength(1);
  });
  it('does nothing when the kill switch is on', async () => {
    const { deps, starts } = await setup(true, 2);
    deps.settings.killSwitch = true;
    expect(await nightlyTick(deps)).toBe('off');
    expect(starts).toHaveLength(0);
  });
});

describe('localClock', () => {
  it('gives the date and hour in a time zone', () => {
    expect(localClock(new Date('2026-12-15T07:30:00Z'), 'America/New_York')).toEqual({ date: '2026-12-15', hour: 2 });
    expect(localClock(new Date('2026-12-15T01:30:00Z'), 'America/Los_Angeles')).toEqual({ date: '2026-12-14', hour: 17 });
    expect(localClock(new Date('2026-12-15T02:00:00Z'), 'Not/AZone')).toEqual({ date: '2026-12-15', hour: 2 });
  });
});
