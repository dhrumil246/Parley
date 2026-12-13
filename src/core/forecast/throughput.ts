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
