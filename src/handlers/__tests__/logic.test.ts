import { describe, it, expect } from 'vitest';
import { jiraEventToChange, shouldEnqueue, cleanSettings, isAdminResponse } from '../logic';
import { DEFAULT_SETTINGS } from '../../core/types';

const issue = { key: 'PAY-40', fields: { summary: 'Add Redis cache to checkout', project: { key: 'PAY' },
  description: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Speed up cart' }] }] } } };

describe('jiraEventToChange', () => {
  it('maps a created issue', () => {
    expect(jiraEventToChange({ eventType: 'avi:jira:created:issue', issue, timestamp: 1 })).toEqual({
      source: { type: 'jira-issue', key: 'PAY-40' }, version: 'created', projectOrSpace: 'PAY', title: 'Add Redis cache to checkout',
      changedFields: [], bodyText: 'Speed up cart', created: true,
    });
  });
  it('maps an update with changelog', () => {
    const c = jiraEventToChange({ eventType: 'avi:jira:updated:issue', issue, changelog: { id: '991', items: [{ field: 'priority', fromString: 'Low', toString: 'High' }] } })!;
    expect(c.version).toBe('cl:991');
    expect(c.changedFields).toEqual([{ field: 'priority', from: 'Low', to: 'High' }]);
  });
  it('maps a comment (ADF or text body)', () => {
    const c = jiraEventToChange({ eventType: 'avi:jira:commented:issue', issue, comment: { id: '5', body: 'We decided to drop Redis' } })!;
    expect(c).toMatchObject({ version: 'cm:5', newComment: 'We decided to drop Redis' });
  });
  it('returns null without an issue key', () => {
    expect(jiraEventToChange({ eventType: 'avi:jira:created:issue' })).toBeNull();
  });
});

describe('shouldEnqueue', () => {
  const s = { ...DEFAULT_SETTINGS, enabledProjects: ['PAY'] };
  const base = jiraEventToChange({ eventType: 'avi:jira:created:issue', issue })!;
  it('only for enabled projects', () => {
    expect(shouldEnqueue(base, s)).toBe(true);
    expect(shouldEnqueue({ ...base, projectOrSpace: 'HR' }, s)).toBe(false);
  });
  it('never when the kill switch is on', () => {
    expect(shouldEnqueue(base, { ...s, killSwitch: true })).toBe(false);
  });
  it('created issues always (reversal check); updates only when prefilter passes', () => {
    const typo = { ...base, created: false, changedFields: [{ field: 'summary', from: 'a', to: 'b' }] };
    expect(shouldEnqueue(typo, s)).toBe(false);
    expect(shouldEnqueue({ ...typo, changedFields: [{ field: 'priority', from: 'Low', to: 'High' }] }, s)).toBe(true);
  });
});

describe('cleanSettings', () => {
  it('clamps the token cap and rejects non-positive capacity', () => {
    expect(cleanSettings({ ...DEFAULT_SETTINGS, dailyTokenCap: 5 }).dailyTokenCap).toBe(10_000);
    expect(cleanSettings({ ...DEFAULT_SETTINGS, dailyTokenCap: 9e9 }).dailyTokenCap).toBe(2_000_000);
    expect(() => cleanSettings({ ...DEFAULT_SETTINGS, teams: [{ id: 't', name: 'T', projectKey: 'T', capacityPerWeek: 0 }] })).toThrow(/capacity/i);
  });
  it('normalises project keys and rejects malformed ones', () => {
    expect(cleanSettings({ ...DEFAULT_SETTINGS, enabledProjects: [' pay ', 'PLAT'] }).enabledProjects).toEqual(['PAY', 'PLAT']);
    expect(() => cleanSettings({ ...DEFAULT_SETTINGS, enabledProjects: ['PAY"; DROP'] })).toThrow(/project key/i);
  });
});

describe('isAdminResponse', () => {
  it('reads ADMINISTER.havePermission', () => {
    expect(isAdminResponse({ permissions: { ADMINISTER: { havePermission: true } } })).toBe(true);
    expect(isAdminResponse({ permissions: {} })).toBe(false);
  });
});
