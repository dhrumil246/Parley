import { describe, it, expect } from 'vitest';
import { verifyCitations, extractIssueKeys, makeResolver, type CitationResolver } from '../citations';
import { HttpError, type JiraClient } from '../../platform/jira';
import type { ConfluenceClient } from '../../platform/confluence';
import type { EvidenceRef } from '../types';

const ref = (key: string, type: EvidenceRef['type'] = 'jira-issue'): EvidenceRef => ({ type, key });
const resolverOf = (exists: (r: EvidenceRef) => boolean | Promise<boolean>): CitationResolver =>
  ({ exists: async (r) => exists(r), urlFor: (r) => `u/${r.key}` });

describe('verifyCitations', () => {
  it('drops refs that do not exist and keeps the rest in order', async () => {
    const r = await verifyCitations([ref('PAY-1'), ref('PAY-999'), ref('PLAT-2')], resolverOf((x) => x.key !== 'PAY-999'));
    expect(r.valid.map((x) => x.key)).toEqual(['PAY-1', 'PLAT-2']);
    expect(r.dropped.map((x) => x.key)).toEqual(['PAY-999']);
  });
  it('dedupes identical refs', async () => {
    const r = await verifyCitations([ref('PAY-1'), ref('PAY-1')], resolverOf(() => true));
    expect(r.valid).toHaveLength(1);
  });
  it('treats a throwing lookup as dropped without failing the batch', async () => {
    const r = await verifyCitations([ref('PAY-1'), ref('BOOM-1')], resolverOf((x) => { if (x.key === 'BOOM-1') throw new Error('x'); return true; }));
    expect(r.valid.map((x) => x.key)).toEqual(['PAY-1']);
    expect(r.dropped.map((x) => x.key)).toEqual(['BOOM-1']);
  });
  it('fills url from the resolver', async () => {
    const r = await verifyCitations([ref('PAY-1')], resolverOf(() => true));
    expect(r.valid[0].url).toBe('u/PAY-1');
  });
});

describe('citation url safety', () => {
  it('ignores a caller-supplied url and always uses the resolver url', async () => {
    const r = await verifyCitations([{ type: 'jira-issue', key: 'PAY-1', url: 'https://evil.example/phish' }], resolverOf(() => true));
    expect(r.valid[0].url).toBe('u/PAY-1');
  });
});

describe('extractIssueKeys', () => {
  it('finds deduped issue keys', () => {
    expect(extractIssueKeys('see PAY-12 and PLAT-3, PAY-12')).toEqual(['PAY-12', 'PLAT-3']);
  });
});

describe('makeResolver', () => {
  const jira = (found: Set<string>): JiraClient => ({
    get: async (p: string) => { const k = p.split('/issue/')[1]?.split('?')[0]; if (k && found.has(k)) return {} as never; throw new HttpError(404, 'nf'); },
    post: async () => { throw new Error('no'); }, put: async () => { throw new Error('no'); },
  });
  const conf = (found: Set<string>): ConfluenceClient => ({
    get: async (p: string) => { if (found.has(p.split('/pages/')[1])) return {} as never; throw new HttpError(404, 'nf'); },
  });
  const r = makeResolver(jira(new Set(['PAY-1'])), conf(new Set(['123'])), new Set(['D-1']), 'https://x.atlassian.net');

  it('checks jira issues, confluence pages and decisions', async () => {
    expect(await r.exists(ref('PAY-1'))).toBe(true);
    expect(await r.exists(ref('PAY-2'))).toBe(false);
    expect(await r.exists(ref('123', 'confluence-page'))).toBe(true);
    expect(await r.exists(ref('D-1', 'decision'))).toBe(true);
    expect(await r.exists(ref('D-2', 'decision'))).toBe(false);
  });
  it('builds browse urls', () => {
    expect(r.urlFor(ref('PAY-1'))).toBe('https://x.atlassian.net/browse/PAY-1');
    expect(r.urlFor(ref('123', 'confluence-page'))).toBe('https://x.atlassian.net/wiki/pages/viewpage.action?pageId=123');
  });
  it('accepts only https bitbucket.org PR urls', async () => {
    expect(await r.exists({ type: 'pr', key: '1', url: 'https://bitbucket.org/acme/repo/pull-requests/1' })).toBe(true);
    expect(await r.exists({ type: 'pr', key: '1', url: 'https://evil.example/pull-requests/1' })).toBe(false);
    expect(await r.exists({ type: 'pr', key: '1', url: 'javascript:alert(1)' })).toBe(false);
    expect(await r.exists({ type: 'pr', key: '1' })).toBe(false);
  });
  it('rethrows non-404 errors so callers count them as dropped, not missing', async () => {
    const bad = makeResolver({ ...jira(new Set()), get: async () => { throw new HttpError(500, 'x'); } }, conf(new Set()), new Set(), 's');
    await expect(bad.exists(ref('PAY-1'))).rejects.toThrow();
  });
});
