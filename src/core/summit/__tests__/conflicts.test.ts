import { describe, it, expect } from 'vitest';
import { detectConflicts } from '../conflicts';
import type { ForecastSummary, Team, WorkBucket } from '../../types';

const teams: Team[] = [
  { id: 'pay', name: 'Payments', projectKey: 'PAY', capacityPerWeek: 10 },
  { id: 'plat', name: 'Platform', projectKey: 'PLAT', capacityPerWeek: 10 },
];
const b = (p: Partial<WorkBucket> & Pick<WorkBucket, 'id' | 'teamId'>): WorkBucket =>
  ({ title: p.id, targetDate: '2027-02-01', remaining: 5, dependsOn: [], issueKeys: [], ...p });
const f = (rows: [string, number, string][]): ForecastSummary =>
  ({ buckets: rows.map(([bucketId, pSlip, p50Finish]) => ({ bucketId, pSlip, p50Finish, p85Finish: p50Finish })), expectedSlips: 0, estimated: false });
const TODAY = '2027-01-04';

describe('detectConflicts', () => {
  it('flags a cross-team dependency whose blocker finishes after the dependent target', () => {
    const A = b({ id: 'PAY-1', teamId: 'pay', dependsOn: ['PLAT-1'] }), B = b({ id: 'PLAT-1', teamId: 'plat' });
    const c = detectConflicts([A, B], f([['PAY-1', 0.6, '2027-02-15'], ['PLAT-1', 0.2, '2027-02-08']]), teams, TODAY);
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ kind: 'dependency', teamIds: ['pay', 'plat'], bucketIds: ['PAY-1', 'PLAT-1'] });
    expect(c[0].evidence.map((e) => e.key)).toEqual(['PAY-1', 'PLAT-1']);
  });
  it('no conflict when the blocker finishes on time', () => {
    const A = b({ id: 'PAY-1', teamId: 'pay', dependsOn: ['PLAT-1'] }), B = b({ id: 'PLAT-1', teamId: 'plat' });
    expect(detectConflicts([A, B], f([['PAY-1', 0.6, '2027-01-25'], ['PLAT-1', 0.1, '2027-01-18']]), teams, TODAY)).toEqual([]);
  });
  it('flags a team whose work exceeds capacity × weeks-to-target by more than 20%', () => {
    const X = b({ id: 'PLAT-2', teamId: 'plat', remaining: 50, targetDate: '2027-02-01' }); // 4 weeks × 10 = 40; 50 > 48
    const c = detectConflicts([X], f([['PLAT-2', 0.9, '2027-02-08']]), teams, TODAY);
    expect(c).toEqual([expect.objectContaining({ kind: 'overcapacity', teamIds: ['plat'], bucketIds: ['PLAT-2'] })]);
  });
  it('returns [] for no buckets', () => {
    expect(detectConflicts([], f([]), teams, TODAY)).toEqual([]);
  });
  it('orders by descending max pSlip', () => {
    const A = b({ id: 'PAY-1', teamId: 'pay', dependsOn: ['PLAT-1'] }), B = b({ id: 'PLAT-1', teamId: 'plat' });
    const X = b({ id: 'PLAT-2', teamId: 'plat', remaining: 100 });
    const c = detectConflicts([A, B, X], f([['PAY-1', 0.4, '2027-02-15'], ['PLAT-1', 0.3, '2027-02-08'], ['PLAT-2', 0.95, '2027-03-01']]), teams, TODAY);
    expect(c.map((x) => x.kind)).toEqual(['overcapacity', 'dependency']);
  });
});
