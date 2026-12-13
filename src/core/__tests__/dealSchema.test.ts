import { describe, it, expect } from 'vitest';
import { DealDraftSchema } from '../schemas';
import { CHAIR_SYSTEM } from '../summit/prompts';

describe('DealDraftSchema', () => {
  it('accepts operations that name their kind as "type" or nest under the kind', () => {
    const r = DealDraftSchema.parse({ summary: 's', operations: [
      { type: 'descope', issueKey: 'PAY-6', rationale: 'r' },
      { changeDueDate: { issueKey: 'PAY-1', dueDate: '2027-01-26', rationale: 'r' } },
    ] });
    expect(r.operations.map((o) => o.kind)).toEqual(['descope', 'changeDueDate']);
  });
  it('still rejects an unknown operation', () => {
    expect(DealDraftSchema.safeParse({ summary: 's', operations: [{ kind: 'deleteProject', issueKey: 'PAY-1' }] }).success).toBe(false);
  });
});

describe('CHAIR_SYSTEM', () => {
  it('shows a concrete operation with its "kind" field', () => {
    expect(CHAIR_SYSTEM).toContain('"kind": "changeDueDate"');
  });
});
