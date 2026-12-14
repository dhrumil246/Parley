import type { WorkBucket } from '../types';
import { simulate } from './montecarlo';

/** One point in past time: what was open, the team's recent throughput, and when each scored bucket really finished. */
export interface BacktestSnapshot { asOf: string; buckets: WorkBucket[]; samplesByTeam: Record<string, number[]>; actualFinish: Record<string, string>; growthByBucket?: Record<string, number[]> }
export interface CalibrationBin { bin: string; predicted: number; observed: number; count: number }
export interface BacktestResult { n: number; hitRate: number; brier: number; baseRate: number; calibration: CalibrationBin[]; generatedAt: string; source: string }

const round = (x: number) => Math.round(x * 1000) / 1000;

/** hitRate: pSlip ≥ 0.5 called the outcome. brier: mean (p − outcome)². Calibration: deciles of p. */
export function score(preds: { p: number; slipped: boolean }[]) {
  const n = preds.length;
  const o = (x: { slipped: boolean }) => (x.slipped ? 1 : 0);
  const bins: CalibrationBin[] = Array.from({ length: 10 }, (_, i) => {
    const inBin = preds.filter((x) => Math.min(9, Math.floor(x.p * 10)) === i);
    const mean = (f: (x: { p: number; slipped: boolean }) => number) => (inBin.length ? round(inBin.reduce((s, x) => s + f(x), 0) / inBin.length) : 0);
    return { bin: `${(i / 10).toFixed(1)}–${((i + 1) / 10).toFixed(1)}`, predicted: mean((x) => x.p), observed: mean(o), count: inBin.length };
  });
  return {
    n,
    hitRate: n ? round(preds.filter((x) => (x.p >= 0.5) === x.slipped).length / n) : 0,
    brier: n ? round(preds.reduce((s, x) => s + (x.p - o(x)) ** 2, 0) / n) : 0,
    baseRate: n ? round(preds.filter((x) => x.slipped).length / n) : 0,
    calibration: bins,
  };
}

/** Replays the forecaster at each snapshot and scores its pSlip against what happened. */
export function runBacktest(snaps: BacktestSnapshot[], opts: { runs?: number; seed?: number; now?: string; source?: string } = {}): BacktestResult {
  const preds = snaps.flatMap((s) => {
    const f = simulate(s.buckets, s.samplesByTeam, { runs: opts.runs ?? 2000, seed: opts.seed ?? 1, startDate: s.asOf, horizonWeeks: 104, growthByBucket: s.growthByBucket });
    return f.buckets.flatMap((b) => {
      const actual = s.actualFinish[b.bucketId];
      const target = s.buckets.find((x) => x.id === b.bucketId)!.targetDate;
      return actual ? [{ p: b.pSlip, slipped: actual > target }] : [];
    });
  });
  return { ...score(preds), generatedAt: opts.now ?? new Date().toISOString().slice(0, 10), source: opts.source ?? '' };
}

/** Throughput variability as multipliers of the median week: quantiles 10/30/50/70/90. */
export function priorShapeFrom(weeklyCounts: number[]): number[] {
  const s = [...weeklyCounts].sort((a, b) => a - b);
  const q = (p: number) => s[Math.floor(p * (s.length - 1))];
  const med = q(0.5) || 1;
  return [0.1, 0.3, 0.5, 0.7, 0.9].map((p) => round(q(p) / med));
}
