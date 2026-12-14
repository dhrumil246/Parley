import { describe, it, expect } from 'vitest';
import { startSummit, approveDeal, scanStep, whyForItem, type Work } from '../service';
import { pageEventToChange } from '../logic';
import { Budget } from '../../core/budget';
import { FakeLlm, MemoryKv, memorySql } from '../../test/fakes';
import { getSummit } from '../../db/summits';
import { saveDeal } from '../../db/deals';
import { upsertDecision } from '../../db/decisions';
import { createReversal } from '../../db/reversals';
import { DEFAULT_SETTINGS, type Deal, type Decision } from '../../core/types';
import type { JiraClient } from '../../platform/jira';
import type { QueueName } from '../../platform/queue';

const adf = (t: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] });
const queue = () => { const pushed: { q: QueueName; p: any }[] = []; return { pushed, push: async (q: QueueName, p: unknown) => { pushed.push({ q, p }); } }; };
const teams = [{ id: 'pay', name: 'Payments', projectKey: 'PAY', capacityPerWeek: 2 }, { id: 'plat', name: 'Platform', projectKey: 'PLAT', capacityPerWeek: 2 }];
const calm: Work = { teams, buckets: [{ id: 'PAY-1', teamId: 'pay', title: 'Easy', targetDate: '2027-12-01', remaining: 1, dependsOn: [], issueKeys: [] }],
  samplesByTeam: { pay: [2, 2, 2, 2], plat: [2, 2, 2, 2] }, estimated: false };
const tight: Work = { ...calm, buckets: [
  { id: 'PLAT-1', teamId: 'plat', title: 'Infra', targetDate: '2027-01-10', remaining: 20, dependsOn: [], issueKeys: [] },
  { id: 'PAY-2', teamId: 'pay', title: 'Checkout', targetDate: '2027-01-12', remaining: 2, dependsOn: ['PLAT-1'], issueKeys: [] }] };

describe('startSummit', () => {
  it('records a no-conflict summit and queues nothing when the plan is safe', async () => {
    const sql = await memorySql(); const q = queue();
    const r = await startSummit({ sql, queue: q, work: async () => calm, today: '2026-12-13', trigger: 'manual' });
    expect(r.conflicts).toEqual([]);
    expect((await getSummit(sql, r.summitId))?.status).toBe('no_conflicts');
    expect(q.pushed).toEqual([]);
  });
  it('queues the first round with the conflict agenda', async () => {
    const sql = await memorySql(); const q = queue();
    const r = await startSummit({ sql, queue: q, work: async () => tight, today: '2026-12-13', trigger: 'manual' });
    expect(r.conflicts.length).toBeGreaterThan(0);
    expect(q.pushed[0]).toMatchObject({ q: 'summit-round', p: { summitId: r.summitId, phase: 'positions' } });
  });
});

const deal: Deal = { id: 'DL-1', summitId: 'S-1', operations: [
  { kind: 'changeDueDate', issueKey: 'PAY-2', dueDate: '2027-02-01', rationale: 'r', evidence: [] }],
  respects: [], overrides: [], errors: [], status: 'proposed', forecastBefore: null, forecastAfter: null } as unknown as Deal;

describe('approveDeal', () => {
  it('blocks when the approver cannot edit an issue in the deal', async () => {
    const sql = await memorySql(); await saveDeal(sql, deal);
    const writes: string[] = [];
    const jira: JiraClient = { get: async () => ({ permissions: { EDIT_ISSUES: { havePermission: false } } }) as never,
      post: async (p) => { writes.push(p); return {} as never; }, put: async (p) => { writes.push(p); return {} as never; } };
    const r = await approveDeal('DL-1', { sql, jira, teams, approverId: 'acc-1', newId: () => 'D-9' });
    expect(r.status).toBe('blocked');
    expect(writes).toEqual([]);
  });
});

describe('scanStep', () => {
  it('extracts decisions from one page of recent issues and re-queues with the next token', async () => {
    const sql = await memorySql(); const kv = new MemoryKv(); const q = queue();
    const jira: JiraClient = {
      post: async () => ({ issues: [{ key: 'PAY-3', fields: { summary: 'Checkout cache', description: null,
        comment: { comments: [{ body: adf('We decided to drop Redis from checkout.') }] } } }], nextPageToken: 'T2' }) as never,
      get: async () => ({ key: 'PAY-3', fields: { summary: 'Checkout cache', description: null, comment: { comments: [{ body: adf('We decided to drop Redis from checkout.') }] }, issuelinks: [] } }) as never,
      put: async () => ({}) as never,
    };
    const llm = new FakeLlm(['{"isDecision":true,"reason":"explicit"}',
      '{"title":"Drop Redis","statement":"Checkout must not use Redis.","rationale":"Eviction storm.","decidedBy":null,"decidedAt":"2026-12-01","alternativesRejected":[],"evidence":[{"type":"jira-issue","key":"PAY-3"}],"confidence":0.9}']);
    const settings = { ...DEFAULT_SETTINGS, enabledProjects: ['PAY'] };
    const next = await scanStep({ id: 'sc1', phase: 'issues', processed: 0 }, {
      sql, kv, queue: q, jira, confluence: { get: async () => ({}) as never }, llm, settings,
      budget: new Budget(kv, { dailyTokenCap: 1e9, killSwitch: false }), resolver: { exists: async () => true, urlFor: (r) => `u/${r.key}` },
      appUrl: 'a', newId: () => 'D-1' });
    expect(next).toMatchObject({ phase: 'issues', cursor: 'T2', processed: 1, found: 1 });
    expect(q.pushed[0].q).toBe('history-scan');
    expect(await kv.get('scan:sc1')).toMatchObject({ processed: 1, found: 1 });
  });
});

describe('whyForItem', () => {
  it('returns decisions touching the item and its open reversals', async () => {
    const sql = await memorySql();
    const d = { id: 'D-1', title: 'No Redis', statement: 's', rationale: 'r', decidedBy: null, decidedAt: '2026-01-01', status: 'active',
      sourceRef: { type: 'confluence-page', key: '7' }, sourceVersion: '1', confidence: 0.9, supersedesId: null, alternativesRejected: [],
      affectedKeys: ['PAY-2'], evidence: [] } as Decision;
    await upsertDecision(sql, d);
    await createReversal(sql, { itemKey: 'PAY-40', decisionId: 'D-1', explanation: 'adds Redis', evidence: [] });
    const all = async () => true;
    expect((await whyForItem('PAY-2', { sql, canSee: all })).decisions.map((x) => x.id)).toEqual(['D-1']);
    expect(await whyForItem('PAY-2', { sql, canSee: async () => false })).toEqual({ decisions: [], reversals: [] });
    expect((await whyForItem('PAY-40', { sql, canSee: async () => false })).reversals).toEqual([]);
    const w = await whyForItem('PAY-40', { sql, canSee: all });
    expect(w.reversals[0]).toMatchObject({ decisionId: 'D-1', decision: { title: 'No Redis' } });
  });
  it('names decisions by title in explanations stored before titles were used', async () => {
    const sql = await memorySql();
    await upsertDecision(sql, { id: 'D-1', title: 'No Redis', statement: 's', rationale: 'r', decidedBy: null, decidedAt: '2026-01-01', status: 'active',
      sourceRef: { type: 'confluence-page', key: '7' }, sourceVersion: '1', confidence: 0.9, supersedesId: null, alternativesRejected: [],
      affectedKeys: [], evidence: [] } as Decision);
    await createReversal(sql, { itemKey: 'PAY-40', decisionId: 'D-1', explanation: 'Reverses D-1 and [D-9a8b7c6d].', evidence: [] });
    const [r] = (await whyForItem('PAY-40', { sql, canSee: async () => true })).reversals;
    expect(r.explanation).toBe('Reverses "No Redis" and another decision.');
  });
});

describe('pageEventToChange', () => {
  it('maps a Confluence page event with a version-stable id', () => {
    expect(pageEventToChange({ eventType: 'avi:confluence:updated:page', content: { id: '77', title: 'ADR-007 Remove Redis', space: { key: 'ENG' }, version: { number: 3 } } }))
      .toMatchObject({ source: { type: 'confluence-page', key: '77' }, version: 'v3', projectOrSpace: 'ENG', title: 'ADR-007 Remove Redis' });
    expect(pageEventToChange({ content: {} })).toBeNull();
  });
});

import { makeCanSee, rejectDeal } from '../service';
describe('makeCanSee', () => {
  const base = { id: 'D-2', title: 't', statement: 's', rationale: 'r', decidedBy: null, decidedAt: '2026-01-01', status: 'active',
    sourceVersion: '1', confidence: 1, supersedesId: null, alternativesRejected: [], evidence: [] } as unknown as Decision;
  it('treats a deal-born decision as visible only when every affected issue is', async () => {
    const seen = new Set(['PAY-1']);
    const canSee = makeCanSee({ exists: async (r) => seen.has(r.key), urlFor: () => '' });
    expect(await canSee({ ...base, sourceRef: { type: 'decision', key: 'DL-1' }, affectedKeys: ['PAY-1', 'PLAT-1'] })).toBe(false);
    expect(await canSee({ ...base, sourceRef: { type: 'decision', key: 'DL-1' }, affectedKeys: ['PAY-1'] })).toBe(true);
    expect(await canSee({ ...base, sourceRef: { type: 'jira-issue', key: 'PLAT-1' }, affectedKeys: [] })).toBe(false);
  });
});
describe('rejectDeal', () => {
  it('requires edit rights on the deal issues, like approval', async () => {
    const sql = await memorySql(); await saveDeal(sql, deal);
    expect(await rejectDeal('DL-1', { sql, canEdit: async () => false })).toEqual({ status: 'blocked', blocked: ['PAY-2'] });
    expect(await rejectDeal('DL-1', { sql, canEdit: async () => true })).toEqual({ status: 'rejected' });
  });
});

import { editCheck } from '../service';
describe('editCheck', () => {
  it('asks Jira about CREATE_ISSUES for a project key and EDIT_ISSUES for an issue key', async () => {
    const asked: string[] = [];
    const jira: JiraClient = { put: async () => ({}) as never, post: async () => ({}) as never,
      get: async (p) => { asked.push(p); return { permissions: { CREATE_ISSUES: { havePermission: true }, EDIT_ISSUES: { havePermission: true } } } as never; } };
    const can = editCheck(jira);
    expect(await can('CORE')).toBe(true);
    expect(await can('PAY-1')).toBe(true);
    expect(asked).toEqual(['/rest/api/3/mypermissions?projectKey=CORE&permissions=CREATE_ISSUES', '/rest/api/3/mypermissions?issueKey=PAY-1&permissions=EDIT_ISSUES']);
  });
});

import { withDeciderNames } from '../service';
describe('withDeciderNames', () => {
  it('shows account ids as display names, once per id, and leaves names alone', async () => {
    const calls: string[] = [];
    const base = { decidedBy: '712020:0721d514-669c-4b99-a453-4ed2d499d994' } as Decision;
    const out = await withDeciderNames([base, { ...base }, { ...base, decidedBy: 'Priya' }, { ...base, decidedBy: null }],
      async (id) => { calls.push(id); return 'Dhrumil Amin'; });
    expect(out.map((d) => d.decidedBy)).toEqual(['Dhrumil Amin', 'Dhrumil Amin', 'Priya', null]);
    expect(calls).toHaveLength(1);
    const unknown = await withDeciderNames([base], async () => null);
    expect(unknown[0].decidedBy).toBeNull();
  });
});
