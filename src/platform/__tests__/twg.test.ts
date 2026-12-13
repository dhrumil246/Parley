import { describe, it, expect } from 'vitest';
import { twgQuery } from '../twg';

describe('twgQuery', () => {
  it('reports scope_missing instead of empty data when scope not granted', async () => {
    const r = await twgQuery('linkedItems', {}, ['read:jira-work'], 'read:graph:confluence', async () => []);
    expect(r).toEqual({ status: 'scope_missing', scope: 'read:graph:confluence' });
  });
  it('returns ok with data when scope granted', async () => {
    expect(await twgQuery('linkedItems', {}, ['read:graph:confluence'], 'read:graph:confluence', async () => [{ id: 'x' }])).toEqual({ status: 'ok', data: [{ id: 'x' }] });
  });
  it('returns error instead of throwing', async () => {
    expect(await twgQuery('q', {}, ['s'], 's', async () => { throw new Error('boom'); })).toEqual({ status: 'error', message: 'boom' });
  });
});
