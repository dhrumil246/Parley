import { describe, it, expect } from 'vitest';
import { validateDeal, applyOpsToBuckets, scoreDeal } from '../validator';
import type { Deal, Decision, Operation, Team, WorkBucket } from '../../types';
import type { CitationResolver } from '../../citations';

const teams: Team[] = [
  { id: 'pay', name: 'Payments', projectKey: 'PAY', capacityPerWeek: 5 },
  { id: 'plat', name: 'Platform', projectKey: 'PLAT', capacityPerWeek: 5 },
];
const TODAY = '2027-01-04';
const buckets = (): WorkBucket[] => [
  { id: 'PAY-1', teamId: 'pay', title: 'Checkout', targetDate: '2027-02-01', remaining: 3, dependsOn: ['PLAT-1'], issueKeys: ['PAY-2', 'PAY-3', 'PAY-4'] },
  { id: 'PLAT-1', teamId: 'plat', title: 'API v3', targetDate: '2027-01-18', remaining: 12, dependsOn: [], issueKeys: Array.from({ length: 12 }, (_, i) => `PLAT-${i + 10}`) },
];
const decision = (p: Partial<Decision> = {}): Decision => ({
  id: 'D-1', title: 'Remove Redis from checkout', statement: 's', rationale: 'r', decidedBy: null, decidedAt: '2026-03-03', status: 'active',
  sourceRef: { type: 'confluence-page', key: '1' }, sourceVersion: '1', confidence: 0.9, supersedesId: null, alternativesRejected: [],
  affectedKeys: ['PAY-3'], evidence: [], ...p,
});
const op = (o: Partial<Operation> & Pick<Operation, 'kind'>): Operation => ({ rationale: 'x', evidence: [], ...o } as Operation);
const deal = (operations: Operation[], p: Partial<Deal> = {}): Deal =>
  ({ id: 'deal1', summitId: 's1', operations, respects: [], overrides: [], forecastBefore: null, forecastAfter: null, status: 'proposed', errors: [], ...p });
const resolver: CitationResolver = { exists: async (r) => r.key !== 'GHOST-1', urlFor: (r) => r.key };
const ctx = (decisions: Decision[] = []) => ({ teams, buckets: buckets(), decisions, resolver, today: TODAY, issueExists: async (k: string) => !k.startsWith('NOPE') });

describe('validateDeal', () => {
  it('accepts a valid deal', async () => {
    expect(await validateDeal(deal([op({ kind: 'descope', issueKey: 'PLAT-10' })]), ctx())).toEqual([]);
  });
  it('citation_unresolved', async () => {
    const e = await validateDeal(deal([op({ kind: 'descope', issueKey: 'PLAT-10', evidence: [{ type: 'jira-issue', key: 'GHOST-1' }] })]), ctx());
    expect(e.map((x) => x.code)).toEqual(['citation_unresolved']);
  });
  it('unknown_issue', async () => {
    expect((await validateDeal(deal([op({ kind: 'descope', issueKey: 'NOPE-1' })]), ctx())).map((x) => x.code)).toEqual(['unknown_issue']);
  });
  it('unknown_team', async () => {
    expect((await validateDeal(deal([op({ kind: 'reassign', issueKey: 'PLAT-10', toTeamId: 'mobile' })]), ctx())).map((x) => x.code)).toEqual(['unknown_team']);
  });
  it('capacity_exceeded when a deal piles work onto a team beyond capacity', async () => {
    const ops = Array.from({ length: 12 }, (_, i) => op({ kind: 'reassign', issueKey: `PLAT-${i + 10}`, toTeamId: 'pay' }));
    const smallPay = teams.map((t) => (t.id === 'pay' ? { ...t, capacityPerWeek: 2 } : t)); // limit 4 weeks × 1.2 × 2 ≈ 9.6 < 15
    expect((await validateDeal(deal(ops), { ...ctx(), teams: smallPay })).map((x) => x.code)).toContain('capacity_exceeded');
  });
  it('does not blame a deal for overload it did not increase', async () => {
    // PLAT is already over capacity (12 items, 2 weeks × 5); descoping one of its items must stay valid.
    expect(await validateDeal(deal([op({ kind: 'descope', issueKey: 'PLAT-11' })]), ctx())).toEqual([]);
  });
  it('decision_violated when an op touches an active decision not respected or overridden', async () => {
    const e = await validateDeal(deal([op({ kind: 'changeDueDate', issueKey: 'PAY-3', dueDate: '2027-03-01' })]), ctx([decision()]));
    expect(e).toEqual([expect.objectContaining({ code: 'decision_violated', ref: 'D-1' })]);
  });
  it('respected or well-justified override passes; short justification fails', async () => {
    const ops = [op({ kind: 'changeDueDate', issueKey: 'PAY-3', dueDate: '2027-03-01' })];
    expect(await validateDeal(deal(ops, { respects: ['D-1'] }), ctx([decision()]))).toEqual([]);
    expect(await validateDeal(deal(ops, { overrides: [{ decisionId: 'D-1', justification: 'Incident INC-212 root cause fixed upstream in v3' }] }), ctx([decision()]))).toEqual([]);
    expect((await validateDeal(deal(ops, { overrides: [{ decisionId: 'D-1', justification: 'because' }] }), ctx([decision()]))).map((x) => x.code)).toEqual(['decision_violated']);
  });
  it('ignores unverified and superseded decisions', async () => {
    const ops = [op({ kind: 'changeDueDate', issueKey: 'PAY-3', dueDate: '2027-03-01' })];
    expect(await validateDeal(deal(ops), ctx([decision({ status: 'unverified' }), decision({ id: 'D-2', status: 'superseded' })]))).toEqual([]);
  });
});

describe('applyOpsToBuckets', () => {
  it('does not mutate input', () => {
    const b = buckets(); const snap = JSON.stringify(b);
    applyOpsToBuckets(b, [op({ kind: 'descope', issueKey: 'PLAT-10' }), op({ kind: 'changeDueDate', issueKey: 'PAY-1', dueDate: '2027-03-01' })], teams);
    expect(JSON.stringify(b)).toBe(snap);
  });
  it('applies descope, reassign, due date, create and Blocks link', () => {
    const r = applyOpsToBuckets(buckets(), [
      op({ kind: 'descope', issueKey: 'PLAT-10' }),
      op({ kind: 'reassign', issueKey: 'PLAT-11', toTeamId: 'pay' }),
      op({ kind: 'changeDueDate', issueKey: 'PLAT-1', dueDate: '2027-02-15' }),
      op({ kind: 'createIssue', projectKey: 'PAY', summary: 's', description: 'd' }),
      op({ kind: 'addLink', fromKey: 'PAY-2', toKey: 'PLAT-12', linkType: 'Blocks' }),
    ], teams);
    const plat = r.find((b) => b.id === 'PLAT-1')!, pay = r.find((b) => b.id === 'PAY-1')!;
    expect(plat.remaining).toBe(10);
    expect(plat.targetDate).toBe('2027-02-15');
    expect(plat.dependsOn).toEqual(['PAY-1']);
    expect(pay.remaining).toBe(5);
  });
});

describe('scoreDeal', () => {
  it('descoping slipping work lowers expected slips', () => {
    const ops = Array.from({ length: 8 }, (_, i) => op({ kind: 'descope', issueKey: `PLAT-${i + 10}` }));
    const s = scoreDeal(deal(ops), buckets(), { pay: [5], plat: [5] }, teams, TODAY);
    expect(s.after.expectedSlips).toBeLessThan(s.before.expectedSlips);
  });
});
