/** Multipliers of configured capacity used when a team has < 4 weeks of history. Task 9 replaces with a Kafka-derived shape. */
export const PRIOR_SHAPE: number[] = [0.5, 0.75, 1, 1, 1.25];

export function throughputSamples(weeklyHistory: number[], capacityPerWeek: number): { samples: number[]; estimated: boolean } {
  return weeklyHistory.length >= 4
    ? { samples: weeklyHistory, estimated: false }
    : { samples: PRIOR_SHAPE.map((m) => m * capacityPerWeek), estimated: true };
}

/** Counts per 7-day bin ending at `now`, oldest bin first. */
export function weeklyResolvedFromChangelog(resolvedDates: string[], weeks: number, now: string): number[] {
  const end = Date.parse(now);
  const bins = new Array(weeks).fill(0);
  for (const d of resolvedDates) {
    const back = Math.floor((end - Date.parse(d)) / (7 * 864e5));
    if (back >= 0 && back < weeks) bins[weeks - 1 - back]++;
  }
  return bins;
}

const WEEK = 7 * 864e5;
/**
 * Weekly scope growth of an epic: child issues created per week over the last 12 weeks, skipping the epic's first week
 * (that's its original plan, not growth). Under two weeks of such history gives no estimate.
 */
export function growthSamples(childCreated: string[], epicCreated: string, now: string): number[] {
  const start = Math.max(Date.parse(epicCreated) + WEEK, Date.parse(now) - 12 * WEEK);
  const weeks = Math.floor((Date.parse(now) - start) / WEEK);
  if (!Number.isFinite(weeks) || weeks < 2) return [];
  return weeklyResolvedFromChangelog(childCreated.filter((d) => d && Date.parse(d) >= start), weeks, now);
}
