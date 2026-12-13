import { describe, it, expect } from 'vitest';
import { opDiff, slipLine, speakerSlot, pct } from './format';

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
});
