import { describe, it, expect } from 'vitest';
import { prefilter, type ChangeEvent } from '../prefilter';

const ev = (p: Partial<ChangeEvent> = {}): ChangeEvent =>
  ({ source: { type: 'jira-issue', key: 'PLAT-5' }, version: '1', projectOrSpace: 'PLAT', title: 'Something', changedFields: [], ...p });

describe('prefilter', () => {
  it('status to Done or Won\'t Do with a comment', () => {
    expect(prefilter(ev({ changedFields: [{ field: 'status', from: 'In Progress', to: 'Done' }], newComment: 'shipping as is' }))).toBe(true);
    expect(prefilter(ev({ changedFields: [{ field: 'status', from: 'To Do', to: "Won't Do" }], newComment: 'out of scope' }))).toBe(true);
    expect(prefilter(ev({ changedFields: [{ field: 'status', from: 'To Do', to: 'Done' }] }))).toBe(false);
  });
  it('priority and fixVersion changes', () => {
    expect(prefilter(ev({ changedFields: [{ field: 'priority', from: 'Low', to: 'High' }] }))).toBe(true);
    expect(prefilter(ev({ changedFields: [{ field: 'Fix Version', from: null, to: '2.0' }] }))).toBe(true);
  });
  it('decision language in a comment', () => {
    expect(prefilter(ev({ newComment: 'We decided to remove Redis from checkout.' }))).toBe(true);
    expect(prefilter(ev({ newComment: 'Going with Postgres instead.' }))).toBe(true);
    expect(prefilter(ev({ newComment: 'looks good, thanks' }))).toBe(false);
  });
  it('ADR / decision / RFC page titles', () => {
    expect(prefilter(ev({ source: { type: 'confluence-page', key: '9' }, title: 'ADR-007: Remove Redis from checkout' }))).toBe(true);
    expect(prefilter(ev({ source: { type: 'confluence-page', key: '9' }, title: 'Team lunch notes' }))).toBe(false);
  });
  it('a summary-only typo edit is not a decision', () => {
    expect(prefilter(ev({ changedFields: [{ field: 'summary', from: 'Chekout', to: 'Checkout' }] }))).toBe(false);
  });
});
