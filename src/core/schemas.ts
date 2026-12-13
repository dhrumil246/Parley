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
  // Drafts may only cite Jira/Confluence/decision keys; urls are never taken from the model.
  evidence: z.array(z.object({ type: z.string(), key: z.string().min(1) }).passthrough())
    .transform((xs) => xs.filter((x) => x.type === 'jira-issue' || x.type === 'confluence-page' || x.type === 'decision')
      .map((x) => ({ type: x.type as 'jira-issue' | 'confluence-page' | 'decision', key: x.key }))),
  confidence: z.number().min(0).max(1),
});
