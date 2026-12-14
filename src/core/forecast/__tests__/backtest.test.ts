import { describe, it, expect } from 'vitest';
import { runBacktest, score, priorShapeFrom, type BacktestSnapshot } from '../backtest';

const bucket = (id: string, remaining: number, targetDate: string) => ({ id, teamId: 'kafka', title: id, targetDate, remaining, dependsOn: [], issueKeys: [] });

describe('backtest', () => {
  it('a perfect predictor scores hitRate 1 and brier 0', () => {
    const snap: BacktestSnapshot = { asOf: '2024-01-01', samplesByTeam: { kafka: [10] },
      buckets: [bucket('early', 5, '2024-02-01'), bucket('late', 100000, '2024-03-01')],
      actualFinish: { early: '2024-01-20', late: '2024-09-01' } };
    const r = runBacktest([snap], { runs: 200, now: '2026-12-14', source: 'test' });
    expect(r).toMatchObject({ n: 2, hitRate: 1, brier: 0, source: 'test', generatedAt: '2026-12-14' });
  });
  it('only buckets with a known finish are scored, but all of them use the team throughput', () => {
    const snap: BacktestSnapshot = { asOf: '2024-01-01', samplesByTeam: { kafka: [10] },
      buckets: [bucket('a', 10, '2024-01-03'), bucket('b', 10, '2024-01-20')], actualFinish: { b: '2024-01-19' } };
    // a is due first and eats week 1, so b finishes end of week 2 (2024-01-15): on time.
    expect(runBacktest([snap], { runs: 50 })).toMatchObject({ n: 1, hitRate: 1 });
  });
  it('always predicting 0.5 gives brier 0.25', () => {
    expect(score([{ p: 0.5, slipped: true }, { p: 0.5, slipped: false }, { p: 0.5, slipped: true }]).brier).toBeCloseTo(0.25);
  });
  it('calibration has ten decile bins whose counts sum to n', () => {
    const s = score([0, 0.05, 0.15, 0.5, 0.95, 1].map((p, i) => ({ p, slipped: i % 2 === 0 })));
    expect(s.calibration).toHaveLength(10);
    expect(s.calibration.reduce((a, b) => a + b.count, 0)).toBe(6);
    expect(s.calibration[9]).toMatchObject({ bin: '0.9–1.0', count: 2 });
  });
  it('priorShapeFrom gives 5 quantiles relative to the median', () => {
    const q = priorShapeFrom([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(q).toHaveLength(5);
    expect(q[2]).toBe(1);
    expect(q[0]).toBeLessThan(1); expect(q[4]).toBeGreaterThan(1);
  });
});
