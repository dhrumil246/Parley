import { describe, it, expect } from 'vitest';
import { memorySql, MemoryKv } from '../../test/fakes';
import { upsertDecision, listDecisions, getDecision, supersede } from '../decisions';
import { createSummit, updateSummitStatus, appendTurn, listTurns, listSummits } from '../summits';
import { saveDeal, getDeal, pendingDeals } from '../deals';
import { getSettings, saveSettings } from '../settings';
import { DEFAULT_SETTINGS, type Deal, type Decision } from '../../core/types';

const decision = (p: Partial<Decision> = {}): Decision => ({
  id: 'D-1', title: 'Remove Redis', statement: 'We remove Redis from checkout', rationale: 'INC', decidedBy: 'acc1', decidedAt: '2026-03-03',
  status: 'active', sourceRef: { type: 'jira-issue', key: 'PLAT-5' }, sourceVersion: 'v1', confidence: 0.8, supersedesId: null,
  alternativesRejected: ['keep'], affectedKeys: ['PLAT-5', 'PAY-7'], evidence: [{ type: 'jira-issue', key: 'PLAT-5' }], ...p,
});

describe('decisions repo', () => {
  it('dedupes the same source key + version', async () => {
    const sql = await memorySql();
    expect(await upsertDecision(sql, decision())).toBe('inserted');
    expect(await upsertDecision(sql, decision({ id: 'D-2' }))).toBe('duplicate');
    expect(await listDecisions(sql)).toHaveLength(1);
  });
  it('round-trips and filters by affected key and status', async () => {
    const sql = await memorySql();
    await upsertDecision(sql, decision());
    await upsertDecision(sql, decision({ id: 'D-2', sourceVersion: 'v2', affectedKeys: ['MOB-1'], status: 'unverified' }));
    expect(await getDecision(sql, 'D-1')).toEqual(decision());
    expect((await listDecisions(sql, { affectedKey: 'PAY-7' })).map((d) => d.id)).toEqual(['D-1']);
    expect((await listDecisions(sql, { status: 'unverified' })).map((d) => d.id)).toEqual(['D-2']);
  });
  it('supersede marks the old decision superseded', async () => {
    const sql = await memorySql();
    await upsertDecision(sql, decision());
    await upsertDecision(sql, decision({ id: 'D-2', sourceVersion: 'v2', supersedesId: 'D-1' }));
    await supersede(sql, 'D-1', 'D-2');
    expect((await getDecision(sql, 'D-1'))?.status).toBe('superseded');
  });
});

describe('summits repo', () => {
  it('creates, updates and orders turns', async () => {
    const sql = await memorySql();
    const s = await createSummit(sql, { trigger: 'manual', status: 'queued', agenda: [] });
    await updateSummitStatus(sql, s.id, 'running');
    await appendTurn(sql, { summitId: s.id, round: 1, speaker: 'Chair', kind: 'proposal', content: 'b', citations: [] });
    await appendTurn(sql, { summitId: s.id, round: 0, speaker: 'Payments', kind: 'position', content: 'a', citations: [{ type: 'jira-issue', key: 'PAY-1' }] });
    await appendTurn(sql, { summitId: s.id, round: 1, speaker: 'Payments', kind: 'accept', content: 'c', citations: [] });
    expect((await listTurns(sql, s.id)).map((t) => t.content)).toEqual(['a', 'b', 'c']);
    expect((await listSummits(sql, 5))[0]).toMatchObject({ id: s.id, status: 'running', trigger: 'manual' });
  });
});

describe('deals repo', () => {
  it('upserts and lists pending', async () => {
    const sql = await memorySql();
    const d: Deal = { id: 'deal1', summitId: 's1', operations: [], respects: [], overrides: [], forecastBefore: null, forecastAfter: null, status: 'proposed', errors: [] };
    await saveDeal(sql, d);
    await saveDeal(sql, { ...d, status: 'contested' });
    expect(await getDeal(sql, 'deal1')).toEqual({ ...d, status: 'contested' });
    expect(await pendingDeals(sql)).toHaveLength(1);
    await saveDeal(sql, { ...d, status: 'approved' });
    expect(await pendingDeals(sql)).toHaveLength(0);
  });
});

describe('settings', () => {
  it('defaults on empty KV and merges saved values', async () => {
    const kv = new MemoryKv();
    expect(await getSettings(kv)).toEqual(DEFAULT_SETTINGS);
    await saveSettings(kv, { ...DEFAULT_SETTINGS, nightlySummit: true });
    expect((await getSettings(kv)).nightlySummit).toBe(true);
  });
});
