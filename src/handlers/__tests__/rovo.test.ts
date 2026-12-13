import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { rovoStartSummit, rovoExplainDeal, rovoWhyIsThis, rovoListDecisions, rovoCheckReversal, type RovoDeps } from '../rovo';
import { Budget } from '../../core/budget';
import { FakeLlm, MemoryKv, memorySql } from '../../test/fakes';
import { upsertDecision } from '../../db/decisions';
import { saveDeal } from '../../db/deals';
import { createSummit } from '../../db/summits';
import { createReversal } from '../../db/reversals';
import type { Deal, Decision } from '../../core/types';

const redis: Decision = { id: 'D-1', title: 'Remove Redis from checkout', statement: 'Checkout must not depend on Redis.', rationale: 'Eviction storm CORE-15.',
  decidedBy: 'Priya', decidedAt: '2026-03-03', status: 'active', sourceRef: { type: 'confluence-page', key: '77' }, sourceVersion: '1', confidence: 0.9,
  supersedesId: null, alternativesRejected: [], affectedKeys: ['PAY-1'], evidence: [{ type: 'jira-issue', key: 'CORE-15' }] };
const hidden: Decision = { ...redis, id: 'D-2', title: 'Secret plan', sourceRef: { type: 'confluence-page', key: '99' }, affectedKeys: ['PAY-1'] };

async function deps(over: Partial<RovoDeps> = {}): Promise<RovoDeps> {
  const sql = await memorySql();
  await upsertDecision(sql, redis); await upsertDecision(sql, { ...hidden, sourceVersion: '2' });
  return {
    sql, appUrl: 'https://site/jira/apps/a/e',
    canSee: async (d) => d.id !== 'D-2',
    withUrls: (d) => ({ ...d, evidence: d.evidence.map((e) => ({ ...e, url: `https://site/browse/${e.key}` })) }),
    start: async () => ({ summitId: 'S-1', conflicts: [{ id: 'c', kind: 'dependency', teamIds: [], bucketIds: [], description: 'PAY-1 waits on CORE-1', evidence: [] }] }),
    issueText: async (k) => `${k}: Add Redis cache to checkout`,
    assertBrowses: async () => {},
    llm: new FakeLlm([]), budget: new Budget(new MemoryKv(), { dailyTokenCap: 1e9, killSwitch: false }),
    resolver: { exists: async () => true, urlFor: (r) => `https://site/browse/${r.key}` },
    ...over,
  };
}

describe('Rovo actions', () => {
  it('startSummit reports the agenda and links Parley for watching and approval', async () => {
    const out = await rovoStartSummit({}, await deps());
    expect(out).toContain('PAY-1 waits on CORE-1');
    expect(out).toContain('(https://site/jira/apps/a/e)');
    expect(await rovoStartSummit({}, await deps({ start: async () => ({ summitId: 'S', conflicts: [] }) }))).toMatch(/No cross-team conflicts/);
  });
  it('explainDeal says so when there is no deal, and otherwise lists ops, forecast and the approval link', async () => {
    expect(await rovoExplainDeal({}, await deps())).toBe('No deals yet. Ask me to start a summit.');
    const d = await deps();
    const fc = (e: number) => ({ buckets: [], expectedSlips: e, estimated: false });
    await saveDeal(d.sql, { id: 'DL-1', summitId: 'S-1', status: 'proposed', errors: [], respects: ['D-1'], overrides: [], forecastBefore: fc(3.8), forecastAfter: fc(0.9),
      operations: [{ kind: 'changeDueDate', issueKey: 'PAY-1', dueDate: '2027-02-07', rationale: 'Blocked by CORE-1.', evidence: [] }] } as Deal);
    const out = await rovoExplainDeal({}, d);
    expect(out).toContain('PAY-1 due → 2027-02-07');
    expect(out).toContain('3.8 → 0.9');
    expect(out).toContain('Remove Redis from checkout'); // respected decision by title
    expect(out).toContain('(https://site/jira/apps/a/e)');
  });
  it('explainDeal checks every project the deal and its summit touch, and hides reasons for hidden decisions', async () => {
    const seen: string[][] = [];
    const d = await deps({ assertBrowses: async (ks) => { seen.push(ks); } });
    await createSummit(d.sql, { trigger: 'manual', status: 'done', agenda: [{ id: 'c', kind: 'dependency', teamIds: [], bucketIds: ['APP-1'], description: 'x', evidence: [] }] })
      .then((s) => saveDeal(d.sql, { id: 'DL-2', summitId: s.id, status: 'proposed', errors: [], respects: [], forecastBefore: null, forecastAfter: null,
        overrides: [{ decisionId: 'D-2', justification: 'SECRET REASON' }],
        operations: [{ kind: 'addLink', fromKey: 'CORE-1', toKey: 'PAY-1', linkType: 'blocks', rationale: 'r', evidence: [] }] } as Deal));
    const out = await rovoExplainDeal({ dealId: 'DL-2' }, d);
    expect(new Set(seen.flat())).toEqual(new Set(['APP', 'CORE', 'PAY']));
    expect(out).not.toContain('SECRET REASON');
  });
  it('whyIsThis cites decisions with links and hides ones the user cannot see', async () => {
    const d = await deps();
    await createReversal(d.sql, { itemKey: 'PAY-1', decisionId: 'D-1', explanation: 'Re-adds Redis.', evidence: [] });
    const out = await rovoWhyIsThis({ issueKey: 'pay-1' }, d);
    expect(out).toContain('Remove Redis from checkout');
    expect(out).toContain('[CORE-15](https://site/browse/CORE-15)');
    expect(out).toContain('Re-adds Redis.');
    expect(out).not.toContain('Secret plan');
    expect(await rovoWhyIsThis({}, d)).toMatch(/Which issue/);
  });
  it('whyIsThis cites the reversed decision and its evidence for a flagged issue the decision does not cover', async () => {
    const d = await deps();
    await createReversal(d.sql, { itemKey: 'PAY-13', decisionId: 'D-1', explanation: 'Re-adds Redis.', evidence: [] });
    const out = await rovoWhyIsThis({ issueKey: 'PAY-13' }, d);
    expect(out).toContain('[CORE-15](https://site/browse/CORE-15)');
    expect(out).toContain('Checkout must not depend on Redis.');
  });
  it('listDecisions filters by query and visibility', async () => {
    const out = await rovoListDecisions({ query: 'redis' }, await deps());
    expect(out).toContain('Remove Redis from checkout');
    expect(out).not.toContain('Secret plan');
    expect(await rovoListDecisions({ query: 'kubernetes' }, await deps())).toMatch(/No recorded decisions match/);
  });
  it('checkReversal judges text against visible decisions without recording anything', async () => {
    const llm = new FakeLlm(['{"reverses":true,"decisionId":"D-1","explanation":"Re-adds Redis to checkout."}']);
    const d = await deps({ llm });
    const out = await rovoCheckReversal({ text: 'Add Redis cache to checkout' }, d);
    expect(out).toContain('Yes: this would reverse');
    expect(out).toContain('Remove Redis from checkout');
    expect(llm.calls[0].messages[0].content).not.toContain('Secret plan');
    const rows = await d.sql.exec('SELECT id FROM reversals');
    expect(rows.rows).toHaveLength(0);
  });
  it('never imports or calls deal approval', () => {
    const src = readFileSync(new URL('../rovo.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/applyDeal|approveDeal|rejectDeal/);
  });
});
