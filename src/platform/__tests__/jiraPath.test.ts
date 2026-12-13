import { describe, it, expect } from 'vitest';
import { assertSafePath } from '../jira';

describe('assertSafePath', () => {
  it('allows product REST paths with query strings', () => {
    expect(() => assertSafePath('/rest/api/3/issue/PAY-1?fields=summary')).not.toThrow();
    expect(() => assertSafePath('/wiki/api/v2/pages/123?body-format=storage')).not.toThrow();
    expect(() => assertSafePath('/rest/agile/1.0/sprint/4/issue')).not.toThrow();
  });
  it('rejects traversal, encoded dots, fragments and foreign prefixes', () => {
    for (const p of ['/rest/api/3/issue/../../admin', '/rest/api/3/issue/%2e%2e/x', '/rest/api/3/issue/PAY-1#x', 'https://evil.example/rest', '/admin/rest', '/rest/api/3/issue/a\\b'])
      expect(() => assertSafePath(p), p).toThrow(/unsafe/i);
  });
});
