import { describe, it, expect } from 'vitest';
import { simulate } from '../montecarlo';
import { throughputSamples, weeklyResolvedFromChangelog, PRIOR_SHAPE } from '../throughput';
import type { WorkBucket } from '../../types';

const START = '2027-01-04';
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const bucket = (p: Partial<WorkBucket> & Pick<WorkBucket, 'id'>): WorkBucket =>
  ({ teamId: 't1', title: p.id, targetDate: addDays(START, 21), remaining: 10, dependsOn: [], issueKeys: [], ...p });

describe('simulate', () => {
  it('is deterministic for the same seed', () => {
    const b = [bucket({ id: 'a' })];
    const s = { t1: [2, 4, 6, 8] };
    expect(simulate(b, s, { startDate: START, seed: 7 })).toEqual(simulate(b, s, { startDate: START, seed: 7 }));
  });
  it('never slips when constant throughput finishes before target', () => {
    const f = simulate([bucket({ id: 'a', targetDate: addDays(START, 21) })], { t1: [5] }, { startDate: START });
    expect(f.buckets[0].pSlip).toBe(0);
    expect(f.buckets[0].p50Finish).toBe(addDays(START, 14));
  });
  it('always slips when target is before the earliest possible finish', () => {
    const f = simulate([bucket({ id: 'a', targetDate: addDays(START, 7) })], { t1: [5] }, { startDate: START });
    expect(f.buckets[0].pSlip).toBe(1);
    expect(f.expectedSlips).toBe(1);
  });
  it('a dependent bucket cannot finish before its blocker', () => {
    const a = bucket({ id: 'a', teamId: 'plat', remaining: 20 });          // 4 weeks at 5/wk
    const b = bucket({ id: 'b', teamId: 'pay', remaining: 1, dependsOn: ['a'] });
    const f = simulate([a, b], { plat: [5], pay: [5] }, { startDate: START });
    const fa = f.buckets.find((x) => x.bucketId === 'a')!, fb = f.buckets.find((x) => x.bucketId === 'b')!;
    expect(fa.p50Finish).toBe(addDays(START, 28));
    expect(fb.p50Finish > fa.p50Finish).toBe(true);
  });
  it('works earliest-target bucket first within a team', () => {
    const late = bucket({ id: 'late', targetDate: addDays(START, 60), remaining: 5 });
    const early = bucket({ id: 'early', targetDate: addDays(START, 7), remaining: 5 });
    const f = simulate([late, early], { t1: [5] }, { startDate: START });
    expect(f.buckets.find((x) => x.bucketId === 'early')!.pSlip).toBe(0);
  });
  it('a never-finishing bucket finishes after the horizon and slips', () => {
    const f = simulate([bucket({ id: 'a' })], { t1: [0] }, { startDate: START, horizonWeeks: 10 });
    expect(f.buckets[0].pSlip).toBe(1);
    expect(f.buckets[0].p85Finish).toBe(addDays(START, 77));
  });
  it('returns an empty summary for no buckets', () => {
    expect(simulate([], {}, { startDate: START })).toEqual({ buckets: [], expectedSlips: 0, estimated: false });
  });
  it('passes the estimated flag through', () => {
    expect(simulate([bucket({ id: 'a' })], { t1: [5] }, { startDate: START, estimated: true }).estimated).toBe(true);
  });
});

describe('throughputSamples', () => {
  it('falls back to prior shape × capacity with under 4 weeks of history', () => {
    expect(throughputSamples([3, 4], 10)).toEqual({ samples: PRIOR_SHAPE.map((m) => m * 10), estimated: true });
  });
  it('uses real history with 4+ weeks', () => {
    expect(throughputSamples([3, 4, 5, 6], 10)).toEqual({ samples: [3, 4, 5, 6], estimated: false });
  });
});

describe('weeklyResolvedFromChangelog', () => {
  it('bins resolved dates into weeks, oldest first, ignoring older dates', () => {
    const now = '2027-01-29';
    expect(weeklyResolvedFromChangelog(['2027-01-28', '2027-01-27', '2027-01-20', '2026-01-01'], 3, now)).toEqual([0, 1, 2]);
  });
});

describe('scope growth', () => {
  const b = { id: 'E', teamId: 't', title: 'E', targetDate: '2026-01-20', remaining: 10, dependsOn: [], issueKeys: [] };
  it('new work arriving each week pushes the finish out', () => {
    const plain = simulate([b], { t: [5] }, { startDate: '2026-01-01', runs: 50 });
    expect(plain.buckets[0].pSlip).toBe(0);
    const grows = simulate([b], { t: [5] }, { startDate: '2026-01-01', runs: 50, growthByBucket: { E: [5] } });
    expect(grows.buckets[0].pSlip).toBe(1);
  });
  it('growth of zero changes nothing', () => {
    const a = simulate([b], { t: [3, 6] }, { startDate: '2026-01-01', runs: 200, seed: 3 });
    const z = simulate([b], { t: [3, 6] }, { startDate: '2026-01-01', runs: 200, seed: 3, growthByBucket: { E: [0] } });
    expect(z.buckets[0].p50Finish).toBe(a.buckets[0].p50Finish);
  });
});

import { growthSamples } from '../throughput';
describe('growthSamples', () => {
  it('counts weekly arrivals after the first week of the epic', () => {
    const now = '2026-12-14';
    // epic created 2026-10-01; one issue in its first week (original scope), three later
    const s = growthSamples(['2026-10-02', '2026-11-20', '2026-11-21', '2026-12-10'], '2026-10-01', now);
    expect(s.reduce((a, b) => a + b, 0)).toBe(3);
    expect(s.length).toBeGreaterThanOrEqual(3);
  });
  it('gives no estimate when the epic or child dates are missing', () => {
    expect(growthSamples([undefined as unknown as string, '2026-11-20'], undefined as unknown as string, '2026-12-14')).toEqual([]);
  });
  it('gives no estimate for an epic younger than three weeks', () => {
    expect(growthSamples(['2026-12-13', '2026-12-13'], '2026-12-13', '2026-12-14')).toEqual([]);
  });
});
