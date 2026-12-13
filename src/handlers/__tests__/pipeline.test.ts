import { describe, it, expect } from 'vitest';
import { processChange, type PipelineDeps } from '../pipeline';
import { Budget } from '../../core/budget';
import { FakeLlm, MemoryKv, memorySql } from '../../test/fakes';
import { upsertDecision, listDecisions } from '../../db/decisions';
import { reversalsForItem } from '../../db/reversals';
import { DEFAULT_SETTINGS, type Decision } from '../../core/types';
import type { JiraClient } from '../../platform/jira';

const redis: Decision = { id: 'D-1', title: 'Remove Redis from checkout', statement: 'Checkout must not depend on Redis caching.',
  rationale: 'Eviction storm PLAT-9', decidedBy: 'Priya', decidedAt: '2026-03-03', status: 'active', sourceRef: { type: 'confluence-page', key: '77' },
  sourceVersion: '1', confidence: 0.9, supersedesId: null, alternativesRejected: [], affectedKeys: ['PLAT-5'], evidence: [{ type: 'jira-issue', key: 'PLAT-9', url: 'u' }] };

async function setup(llmReplies: string[], commentProjects: string[] = []) {
  const sql = await memorySql();
  await upsertDecision(sql, redis);
  const comments: string[] = [];
  const jira: JiraClient = {
    get: async (p: string) => ({ key: 'PAY-40', fields: { summary: 'Add Redis cache to checkout', description: null, comment: { comments: [] }, issuelinks: [] } }) as never,
    post: async (p: string, b: any) => { comments.push(`${p} ${JSON.stringify(b)}`); return {} as never; },
    put: async () => ({}) as never,
  };
  const deps: PipelineDeps = { sql, jira, confluence: { get: async () => { throw new Error('no'); } }, llm: new FakeLlm(llmReplies),
    budget: new Budget(new MemoryKv(), { dailyTokenCap: 1e9, killSwitch: false }), resolver: { exists: async () => true, urlFor: (r) => `u/${r.key}` },
    settings: { ...DEFAULT_SETTINGS, enabledProjects: ['PAY'], commentProjects }, appUrl: 'https://site/jira/apps/parley', newId: () => 'D-new' };
  return { sql, deps, comments };
}
const created = { source: { type: 'jira-issue' as const, key: 'PAY-40' }, version: 'created', projectOrSpace: 'PAY', title: 'Add Redis cache to checkout', changedFields: [], created: true };

describe('processChange', () => {
  it('flags a new issue that reverses an active decision and records a reversal', async () => {
    const { sql, deps, comments } = await setup(['{"reverses":true,"decisionId":"D-1","explanation":"Re-adds Redis to checkout."}']);
    const r = await processChange(created, deps);
    expect(r.reversal).toBe(true);
    expect((await reversalsForItem(sql, 'PAY-40'))[0]).toMatchObject({ decisionId: 'D-1', status: 'open' });
    expect(comments).toEqual([]); // comments off by default
  });
  it('posts a Jira comment only for comment-enabled projects', async () => {
    const { deps, comments } = await setup(['{"reverses":true,"decisionId":"D-1","explanation":"Re-adds Redis."}'], ['PAY']);
    await processChange(created, deps);
    expect(comments[0]).toContain('/rest/api/3/issue/PAY-40/comment');
    expect(comments[0]).toContain('Override with reason or reconsider in ');
    expect(comments[0]).toContain('"href":"https://site/jira/apps/parley"');
  });
  it('does not record the same open reversal twice', async () => {
    const { sql, deps } = await setup(['{"reverses":true,"decisionId":"D-1","explanation":"x"}', '{"reverses":true,"decisionId":"D-1","explanation":"x"}']);
    await processChange(created, deps);
    await processChange({ ...created, version: 'cl:2', created: false, changedFields: [{ field: 'priority', from: 'Low', to: 'High' }] }, { ...deps, llm: new FakeLlm(['{"isDecision":false,"reason":"x"}', '{"reverses":true,"decisionId":"D-1","explanation":"x"}']) });
    expect(await reversalsForItem(sql, 'PAY-40')).toHaveLength(1);
  });
  it('extracts a decision from a decision-like change', async () => {
    const draft = JSON.stringify({ title: 'Raise checkout priority', statement: 'Checkout v2 is top priority.', rationale: 'Q1 revenue', decidedBy: null,
      decidedAt: '2027-01-04', alternativesRejected: [], evidence: [{ type: 'jira-issue', key: 'PAY-40' }], confidence: 0.7 });
    const { sql, deps } = await setup(['{"isDecision":true,"reason":"priority"}', draft, '{"reverses":false,"decisionId":null,"explanation":""}']);
    const r = await processChange({ ...created, version: 'cl:7', created: false, changedFields: [{ field: 'priority', from: 'Low', to: 'Highest' }] }, deps);
    expect(r.decision).toBe('inserted');
    expect((await listDecisions(sql)).map((d) => d.title)).toContain('Raise checkout priority');
  });
});
