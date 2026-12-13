import { describe, it, expect } from 'vitest';
import { planOperation, preflight, applyDeal } from '../jiraOps';
import { memorySql } from '../../../test/fakes';
import { saveDeal } from '../../../db/deals';
import { listDecisions } from '../../../db/decisions';
import type { Deal, Operation, Team } from '../../types';
import type { JiraClient } from '../../../platform/jira';

const teams: Team[] = [{ id: 'plat', name: 'Platform', projectKey: 'PLAT', capacityPerWeek: 5 }];
const op = (o: Partial<Operation> & Pick<Operation, 'kind'>): Operation => ({ rationale: 'r', evidence: [], ...o } as Operation);

describe('planOperation', () => {
  it('maps each operation kind to Jira requests', () => {
    expect(planOperation(op({ kind: 'changeDueDate', issueKey: 'PAY-1', dueDate: '2027-02-01' }), teams))
      .toEqual([{ method: 'PUT', path: '/rest/api/3/issue/PAY-1', body: { fields: { duedate: '2027-02-01' } } }]);
    expect(planOperation(op({ kind: 'moveSprint', issueKey: 'PAY-1', sprintId: 7 }), teams))
      .toEqual([{ method: 'POST', path: '/rest/agile/1.0/sprint/7/issue', body: { issues: ['PAY-1'] } }]);
    expect(planOperation(op({ kind: 'descope', issueKey: 'PAY-1' }), teams))
      .toEqual([{ method: 'PUT', path: '/rest/api/3/issue/PAY-1', body: { update: { labels: [{ add: 'parley-descoped' }] } } }]);
    expect(planOperation(op({ kind: 'addLink', fromKey: 'PLAT-1', toKey: 'PAY-1', linkType: 'Blocks' }), teams))
      .toEqual([{ method: 'POST', path: '/rest/api/3/issueLink', body: { type: { name: 'Blocks' }, outwardIssue: { key: 'PLAT-1' }, inwardIssue: { key: 'PAY-1' } } }]);
    const create = planOperation(op({ kind: 'createIssue', projectKey: 'PLAT', summary: 'Spike', description: 'why' }), teams)[0];
    expect(create).toMatchObject({ method: 'POST', path: '/rest/api/3/issue', body: { fields: { project: { key: 'PLAT' }, summary: 'Spike', issuetype: { name: 'Task' } } } });
    const reassign = planOperation(op({ kind: 'reassign', issueKey: 'PAY-2', toTeamId: 'plat' }), teams);
    expect(reassign[0]).toEqual({ method: 'PUT', path: '/rest/api/3/issue/PAY-2', body: { update: { labels: [{ add: 'parley-team-plat' }] } } });
    expect(reassign[1]).toMatchObject({ method: 'POST', path: '/rest/api/3/issue/PAY-2/comment' });
  });
  it('encodes issue keys in paths', () => {
    expect(planOperation(op({ kind: 'descope', issueKey: 'PAY-1/../x' }), teams)[0].path).toBe('/rest/api/3/issue/PAY-1%2F..%2Fx');
  });
});

describe('preflight', () => {
  it('lists every issue the approver cannot edit', async () => {
    const deal = { operations: [op({ kind: 'descope', issueKey: 'PAY-1' }), op({ kind: 'descope', issueKey: 'PAY-3' })] } as Deal;
    expect(await preflight(deal, async (k) => k !== 'PAY-3')).toEqual({ ok: false, blocked: ['PAY-3'] });
  });
  it('checks project create rights for createIssue via its project key', async () => {
    const deal = { operations: [op({ kind: 'createIssue', projectKey: 'PLAT', summary: 's', description: '' })] } as Deal;
    expect(await preflight(deal, async (k) => k !== 'PLAT')).toEqual({ ok: false, blocked: ['PLAT'] });
  });
});

describe('applyDeal', () => {
  const baseDeal: Deal = { id: 'deal1', summitId: 's1', operations: [op({ kind: 'descope', issueKey: 'PAY-1' }), op({ kind: 'descope', issueKey: 'PAY-3' })],
    respects: [], overrides: [], forecastBefore: null, forecastAfter: null, status: 'proposed', errors: [] };
  const recordingJira = () => {
    const writes: string[] = [];
    const jira: JiraClient = { get: async () => ({}) as never, post: async (p) => { writes.push(`POST ${p}`); return {} as never; }, put: async (p) => { writes.push(`PUT ${p}`); return {} as never; } };
    return { jira, writes };
  };

  it('applies nothing when any issue is blocked', async () => {
    const sql = await memorySql(); await saveDeal(sql, baseDeal);
    const { jira, writes } = recordingJira();
    const r = await applyDeal('deal1', { sql, jira, teams, canEdit: async (k) => k !== 'PAY-3', approverId: 'u1', newId: () => 'D-1' });
    expect(r).toEqual({ status: 'blocked', blocked: ['PAY-3'] });
    expect(writes).toEqual([]);
  });
  it('refuses invalid deals without writing', async () => {
    const sql = await memorySql(); await saveDeal(sql, { ...baseDeal, status: 'invalid' });
    const { jira, writes } = recordingJira();
    expect((await applyDeal('deal1', { sql, jira, teams, canEdit: async () => true, approverId: 'u1', newId: () => 'D-1' })).status).toBe('invalid');
    expect(writes).toEqual([]);
  });
  it('applies all ops, marks the deal approved and records it as a decision', async () => {
    const sql = await memorySql(); await saveDeal(sql, baseDeal);
    const { jira, writes } = recordingJira();
    const r = await applyDeal('deal1', { sql, jira, teams, canEdit: async () => true, approverId: 'u1', newId: () => 'D-1' });
    expect(r.status).toBe('applied');
    expect(writes).toEqual(['PUT /rest/api/3/issue/PAY-1', 'PUT /rest/api/3/issue/PAY-3']);
    const [d] = await listDecisions(sql);
    expect(d).toMatchObject({ id: 'D-1', sourceRef: { type: 'decision', key: 'deal1' }, affectedKeys: ['PAY-1', 'PAY-3'], decidedBy: 'u1', status: 'active' });
  });
  it('applies a deal only once under concurrent approvals', async () => {
    const sql = await memorySql(); await saveDeal(sql, baseDeal);
    const { jira, writes } = recordingJira();
    const d = { sql, jira, teams, canEdit: async () => true, approverId: 'u1', newId: () => 'D-1' };
    const [a, b] = await Promise.all([applyDeal('deal1', d), applyDeal('deal1', d)]);
    expect([a.status, b.status].sort()).toEqual(['applied', 'invalid']);
    expect(writes).toHaveLength(2); // two ops, applied once
  });
  it('releases the claim when preflight blocks, so the deal can be approved later', async () => {
    const sql = await memorySql(); await saveDeal(sql, baseDeal);
    const { jira } = recordingJira();
    await applyDeal('deal1', { sql, jira, teams, canEdit: async (k) => k !== 'PAY-3', approverId: 'u1', newId: () => 'D-1' });
    expect((await applyDeal('deal1', { sql, jira, teams, canEdit: async () => true, approverId: 'u1', newId: () => 'D-1' })).status).toBe('applied');
  });
  it('reports per-op failures without stopping the rest', async () => {
    const sql = await memorySql(); await saveDeal(sql, baseDeal);
    const jira: JiraClient = { get: async () => ({}) as never, post: async () => ({}) as never,
      put: async (p) => { if (p.includes('PAY-1')) throw new Error('409'); return {} as never; } };
    const r = await applyDeal('deal1', { sql, jira, teams, canEdit: async () => true, approverId: 'u1', newId: () => 'D-1' });
    expect(r.results).toEqual([{ op: 0, ok: false, error: '409' }, { op: 1, ok: true }]);
  });
});
