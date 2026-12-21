import type { WorkBucket } from '../types';

export interface WhatIf {
  epicId: string;
  /** Shift the epic's due date by whole weeks (negative = earlier). */
  dueWeeks?: number;
  /** Open issues removed from the epic's scope. */
  deScope?: number;
  /** Multiplies the epic's team weekly pace (1 = unchanged). */
  paceFactor?: number;
  /** Drop the epic's cross-team dependencies. */
  ignoreBlockers?: boolean;
}

type WorkLike = { buckets: WorkBucket[]; samplesByTeam: Record<string, number[]> };

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.trunc(n)));
const addDays = (d: string, days: number) => new Date(Date.parse(d) + days * 864e5).toISOString().slice(0, 10);

/**
 * Applies one what-if to a copy of the work. Inputs are clamped; an unknown epic throws.
 * The Monte Carlo draws from the same seed before and after, so a delta reflects only the change.
 */
export function applyWhatIf<W extends WorkLike>(w: W, mod: WhatIf): W {
  const epic = w.buckets.find((b) => b.id === mod.epicId);
  if (!epic) throw new Error(`Unknown epic ${mod.epicId}`);
  const dueWeeks = clamp(Number.isFinite(mod.dueWeeks) ? mod.dueWeeks! : 0, -26, 26);
  const deScope = clamp(Number.isFinite(mod.deScope) ? mod.deScope! : 0, 0, epic.remaining);
  const pace = Number.isFinite(mod.paceFactor) ? Math.min(4, Math.max(0.25, mod.paceFactor!)) : 1;
  const buckets = w.buckets.map((b) => b.id !== epic.id ? b : {
    ...b,
    targetDate: addDays(b.targetDate, dueWeeks * 7),
    remaining: b.remaining - deScope,
    dependsOn: mod.ignoreBlockers ? [] : b.dependsOn,
  });
  const samplesByTeam = pace === 1 ? w.samplesByTeam : { ...w.samplesByTeam, [epic.teamId]: (w.samplesByTeam[epic.teamId] ?? []).map((s) => s * pace) };
  return { ...w, buckets, samplesByTeam };
}
