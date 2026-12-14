import { describe, it, expect } from 'vitest';
import { opDiff, slipLine, speakerSlot, pct, change, opKeys, uniqueRefs } from './format';

describe('format', () => {
  it('renders descope as a removal and reassign with the team name', () => {
    expect(opDiff({ kind: 'descope', issueKey: 'PAY-2', rationale: '' })).toEqual([{ sign: '-', text: 'PAY-2 descoped from this release' }]);
    expect(opDiff({ kind: 'reassign', issueKey: 'PAY-2', toTeamId: 'plat', rationale: '' }, () => 'Platform')[0].text).toBe('PAY-2 assigned to Platform');
  });
  it('says when the forecast does not move', () => {
    expect(slipLine(2.04, 2.0)).toBe('Expected slips stay at 2.0');
    expect(slipLine(2.4, 0.6)).toBe('Expected slips 2.4 → 0.6');
  });
  it('gives teams stable colour slots and the chair none', () => {
    expect(speakerSlot('plat', ['pay', 'plat'])).toBe(2);
    expect(speakerSlot('chair', ['pay', 'plat'])).toBeNull();
    expect(pct(0.856)).toBe('86%');
  });
  it('splits a change into the issue it touches and what happens to it', () => {
    expect(change({ kind: 'changeDueDate', issueKey: 'PAY-12', dueDate: '2027-01-26', rationale: '' })).toEqual({ sign: '+', key: 'PAY-12', text: 'Due date set to 2027-01-26' });
    expect(change({ kind: 'addLink', fromKey: 'CORE-1', toKey: 'PAY-1', linkType: 'Blocks', rationale: '' })).toEqual({ sign: '+', key: 'CORE-1', text: 'blocks PAY-1' });
    expect(change({ kind: 'createIssue', projectKey: 'CORE', summary: 'Rate limiter', rationale: '' })).toEqual({ sign: '+', key: 'CORE', text: 'New issue: Rate limiter', isNew: true });
    expect(opKeys({ kind: 'addLink', fromKey: 'CORE-1', toKey: 'PAY-1', linkType: 'Blocks', rationale: '' })).toEqual(['CORE-1', 'PAY-1']);
  });
  it('drops repeated citations, keeping the first', () => {
    const r = (key: string, type = 'jira-issue') => ({ type, key });
    expect(uniqueRefs([r('CORE-1'), r('PAY-1'), r('CORE-1'), r('CORE-1', 'decision')])).toEqual([r('CORE-1'), r('PAY-1'), r('CORE-1', 'decision')]);
  });
});
