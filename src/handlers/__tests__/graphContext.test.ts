import { describe, it, expect } from 'vitest';
import { graphContext, type GraphDeps } from '../graphContext';
import type { Decision } from '../../core/types';

const dec = (id: string, affected: string[], source = { type: 'jira-issue', key: 'CORE-16' }): Decision => ({
  id, title: `Decision ${id}`, statement: 's', rationale: 'r', decidedBy: null, decidedAt: '2026-01-01', status: 'active',
  sourceRef: source as Decision['sourceRef'], sourceVersion: '1', confidence: 1, supersedesId: null, alternativesRejected: [], affectedKeys: affected, evidence: [],
});

function deps(over: Partial<GraphDeps> = {}): GraphDeps {
  const all = [dec('D-1', ['CORE-1']), dec('D-2', ['PAY-13']), dec('D-3', ['CORE-1'], { type: 'confluence-page', key: '77' }), dec('D-9', ['CORE-1'])];
  return {
    related: async (kind) => (kind === 'BLOCKED_BY' ? [{ key: 'CORE-1', summary: 'Rate limiter', url: 'https://s/browse/CORE-1' }] : []),
    decisions: async () => all,
    canSee: async (d) => d.id !== 'D-9',
    people: async (pageId) => (pageId === '77' ? [{ name: 'Priya Natarajan', role: 'owner' as const }] : []),
    ...over,
  };
}

describe('graphContext', () => {
  it('surfaces visible decisions recorded on related work, by relation', async () => {
    const c = await graphContext('PAY-13', deps());
    expect(c.status).toBe('ok');
    expect(c.related).toEqual([{ kind: 'BLOCKED_BY', key: 'CORE-1', summary: 'Rate limiter', url: 'https://s/browse/CORE-1', decisionIds: ['D-1', 'D-3'] }]);
  });
  it('does not repeat decisions already on the issue itself', async () => {
    const c = await graphContext('PAY-13', deps({ related: async () => [{ key: 'CORE-1', summary: '', url: '' }],
      decisions: async () => [dec('D-2', ['PAY-13', 'CORE-1'])] }));
    expect(c.related.flatMap((r) => r.decisionIds)).toEqual([]);
  });
  it('names the people behind decisions taken from Confluence pages', async () => {
    const c = await graphContext('PAY-13', deps());
    expect(c.people).toEqual({ 'D-3': [{ name: 'Priya Natarajan', role: 'owner' }] });
  });
  it('reports the graph as unavailable instead of failing the panel', async () => {
    const c = await graphContext('PAY-13', deps({ related: async () => { throw new Error('scope'); } }));
    expect(c).toMatchObject({ status: 'unavailable', related: [] });
  });
});
