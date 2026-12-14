export type Op =
  | { kind: 'reassign'; issueKey: string; toTeamId: string; rationale: string }
  | { kind: 'changeDueDate'; issueKey: string; dueDate: string; rationale: string }
  | { kind: 'moveSprint'; issueKey: string; sprintId: number; rationale: string }
  | { kind: 'descope'; issueKey: string; rationale: string }
  | { kind: 'addLink'; fromKey: string; toKey: string; linkType: string; rationale: string }
  | { kind: 'createIssue'; projectKey: string; summary: string; rationale: string };

/** One deal operation as diff lines: what goes away (−) and what appears (+). */
export function opDiff(o: Op, teamName: (id: string) => string = (x) => x): { sign: '-' | '+'; text: string }[] {
  switch (o.kind) {
    case 'reassign': return [{ sign: '+', text: `${o.issueKey} assigned to ${teamName(o.toTeamId)}` }];
    case 'changeDueDate': return [{ sign: '+', text: `${o.issueKey} due ${o.dueDate}` }];
    case 'moveSprint': return [{ sign: '+', text: `${o.issueKey} moved to sprint ${o.sprintId}` }];
    case 'descope': return [{ sign: '-', text: `${o.issueKey} descoped from this release` }];
    case 'addLink': return [{ sign: '+', text: `${o.fromKey} ${o.linkType.toLowerCase()} ${o.toKey}` }];
    case 'createIssue': return [{ sign: '+', text: `New ${o.projectKey} issue: ${o.summary}` }];
  }
}

export const pct = (p: number) => `${Math.round(p * 100)}%`;

export function slipLine(before: number, after: number): string {
  const f = (n: number) => n.toFixed(1);
  if (Math.abs(before - after) < 0.05) return `Expected slips stay at ${f(before)}`;
  return `Expected slips ${f(before)} → ${f(after)}`;
}

/** Stable colour slot per speaker; the chair has none. */
export function speakerSlot(speaker: string, teamIds: string[]): number | null {
  const i = teamIds.indexOf(speaker);
  return i < 0 ? null : (i % 8) + 1;
}

/** A change as the issue it touches (or the project a new issue lands in) and what happens to it. */
export function change(o: Op, teamName: (id: string) => string = (x) => x): { sign: '-' | '+'; key: string; text: string; isNew?: true } {
  switch (o.kind) {
    case 'reassign': return { sign: '+', key: o.issueKey, text: `Moved to ${teamName(o.toTeamId)}` };
    case 'changeDueDate': return { sign: '+', key: o.issueKey, text: `Due date set to ${o.dueDate}` };
    case 'moveSprint': return { sign: '+', key: o.issueKey, text: `Moved to sprint ${o.sprintId}` };
    case 'descope': return { sign: '-', key: o.issueKey, text: 'Descoped from this release' };
    case 'addLink': return { sign: '+', key: o.fromKey, text: `${o.linkType.toLowerCase()} ${o.toKey}` };
    case 'createIssue': return { sign: '+', key: o.projectKey, text: `New issue: ${o.summary}`, isNew: true };
  }
}
export const opKeys = (o: Op): string[] =>
  o.kind === 'addLink' ? [o.fromKey, o.toKey] : o.kind === 'createIssue' ? [] : [o.issueKey];

export const uniqueRefs = <T extends { type: string; key: string }>(refs: T[]): T[] =>
  refs.filter((r, i) => refs.findIndex((x) => x.type === r.type && x.key === r.key) === i);
