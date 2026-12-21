import { describe, it, expect } from 'vitest';
import { applyWhatIf } from '../whatif';
import { simulate } from '../montecarlo';
import type { WorkBucket } from '../../types';

const START = '2027-01-04';
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const bucket = (p: Partial<WorkBucket> & Pick<WorkBucket, 'id'>): WorkBucket =>
  ({ teamId: 't1', title: p.id, targetDate: addDays(START, 21), remaining: 4, dependsOn: [], issueKeys: [], ...p });
const slip = (w: { buckets: WorkBucket[]; samplesByTeam: Record<string, number[]> }, id: string) =>
  simulate(w.buckets, w.samplesByTeam, { startDate: START }).buckets.find((b) => b.bucketId === id)!.pSlip;

describe('applyWhatIf', () => {
  const work = () => ({ buckets: [bucket({ id: 'a', targetDate: addDays(START, 14) })], samplesByTeam: { t1: [1] } });

  it('moving the due date later removes the slip', () => {
    const w = work();
    expect(slip(w, 'a')).toBe(1);
    expect(slip(applyWhatIf(w, { epicId: 'a', dueWeeks: 2 }), 'a')).toBe(0);
  });
  it('de-scoping down to zero open issues removes the slip', () => {
    expect(slip(applyWhatIf(work(), { epicId: 'a', deScope: 4 }), 'a')).toBe(0);
  });
  it('adding team pace removes the slip', () => {
    expect(slip(applyWhatIf(work(), { epicId: 'a', paceFactor: 2 }), 'a')).toBe(0);
  });
  it('ignoring blockers lets a dependent epic finish on time', () => {
    const w = {
      buckets: [
        bucket({ id: 'blocker', teamId: 'plat', remaining: 4 }),
        bucket({ id: 'dep', teamId: 'pay', remaining: 1, targetDate: addDays(START, 14), dependsOn: ['blocker'] }),
      ],
      samplesByTeam: { plat: [1], pay: [1] },
    };
    expect(slip(w, 'dep')).toBe(1);
    expect(slip(applyWhatIf(w, { epicId: 'dep', ignoreBlockers: true }), 'dep')).toBe(0);
  });
  it('clamps inputs and never mutates the input work', () => {
    const w = work();
    const mod = applyWhatIf(w, { epicId: 'a', deScope: 99, paceFactor: 100 });
    expect(mod.buckets[0].remaining).toBe(0);
    expect(mod.samplesByTeam.t1[0]).toBe(4);
    expect(w.buckets[0].remaining).toBe(4);
    expect(w.samplesByTeam.t1[0]).toBe(1);
  });
  it('throws on an unknown epic', () => {
    expect(() => applyWhatIf(work(), { epicId: 'nope' })).toThrow(/Unknown epic/);
  });
});
