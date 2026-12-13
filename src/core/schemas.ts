import { z } from 'zod';

const Evidence = z.object({ type: z.enum(['jira-issue', 'confluence-page', 'decision', 'pr']), key: z.string().min(1), url: z.string().optional() });
export const EvidenceSchema = Evidence;

export const ClassifySchema = z.object({ isDecision: z.boolean(), reason: z.string() });

export const DecisionDraftSchema = z.object({
  title: z.string().min(3).max(200),
  statement: z.string().min(3),
  rationale: z.string(),
  decidedBy: z.string().nullable(),
  decidedAt: z.string(),
  alternativesRejected: z.array(z.string()).default([]),
  evidence: z.array(Evidence),
  confidence: z.number().min(0).max(1),
});
