import { describe, it, expect } from 'vitest';
import { loadWork } from '../workLoader';
import { DEFAULT_SETTINGS } from '../../core/types';
import type { JiraClient } from '../jira';

const issue = (key: string, fields: Record<string, unknown>) => ({ key, fields: { issuelinks: [], ...fields } });
const blockedBy = (key: string) => ({ type: { name: 'Blocks' }, inwardIssue: { key } });

function fakeJira(byJql: (jql: string) => unknown[]): JiraClient {
  return {
    get: async () => { throw new Error('unused'); },
    put: async () => { throw new Error('unused'); },
    post: async (path: string, body: any) => {
      if (path !== '/rest/api/3/search/jql') throw new Error(path);
      return { issues: byJql(body.jql) } as never;
    },
  };
}

describe('loadWork', () => {
  const settings = { ...DEFAULT_SETTINGS, teams: [
    { id: 'pay', name: 'Payments', projectKey: 'PAY', capacityPerWeek: 8 },
    { id: 'plat', name: 'Platform', projectKey: 'PLAT', capacityPerWeek: 6 },
  ] };
  const jira = fakeJira((jql) => {
    if (jql.includes('issuetype = Epic') && jql.includes('PAY')) return [issue('PAY-1', { summary: 'Checkout v2', duedate: '2027-02-01' })];
    if (jql.includes('issuetype = Epic') && jql.includes('PLAT')) return [issue('PLAT-1', { summary: 'Payments API v3', duedate: '2027-01-25' })];
    if (jql.startsWith('parent in')) return [
      issue('PAY-2', { parent: { key: 'PAY-1' }, issuelinks: [blockedBy('PLAT-2')] }),
      issue('PAY-3', { parent: { key: 'PAY-1' } }),
      issue('PLAT-2', { parent: { key: 'PLAT-1' } }),
    ];
    if (jql.includes('resolved >=') && jql.includes('PAY')) return ['2027-01-01', '2026-12-25', '2026-12-18', '2026-12-11'].map((d, i) => issue(`PAY-9${i}`, { resolutiondate: `${d}T10:00:00.000+0000` }));
    return [];
  });

  it('maps epics to buckets with open-child counts and cross-epic Blocks links', async () => {
    const w = await loadWork(settings, jira, '2027-01-04');
    expect(w.buckets).toEqual([
      { id: 'PAY-1', teamId: 'pay', title: 'Checkout v2', targetDate: '2027-02-01', remaining: 2, dependsOn: ['PLAT-1'], issueKeys: ['PAY-2', 'PAY-3'] },
      { id: 'PLAT-1', teamId: 'plat', title: 'Payments API v3', targetDate: '2027-01-25', remaining: 1, dependsOn: [], issueKeys: ['PLAT-2'] },
    ]);
  });
  it('uses history when ≥4 weeks exist and marks estimated when any team falls back', async () => {
    const w = await loadWork(settings, jira, '2027-01-04');
    expect(w.samplesByTeam.pay).toEqual([1, 1, 1, 1]); // leading empty weeks trimmed (team not yet active)
    expect(w.samplesByTeam.plat).toHaveLength(5); // PRIOR_SHAPE fallback
    expect(w.estimated).toBe(true);
  });
});
