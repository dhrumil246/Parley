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

// ---- Summit ----
const DraftEvidence = z.array(z.object({ type: z.string(), key: z.string().min(1) }).passthrough())
  .transform((xs) => xs.filter((x) => x.type === 'jira-issue' || x.type === 'confluence-page' || x.type === 'decision')
    .map((x) => ({ type: x.type as 'jira-issue' | 'confluence-page' | 'decision', key: x.key })));

export const PositionSchema = z.object({
  content: z.string().min(1), needs: z.array(z.string()).default([]), offers: z.array(z.string()).default([]),
  redLines: z.array(z.string()).default([]), citations: DraftEvidence.default([]),
});

const opBase = { rationale: z.string().default(''), evidence: DraftEvidence.default([]) };
const OP_KINDS = ['reassign', 'changeDueDate', 'moveSprint', 'descope', 'addLink', 'createIssue'];
/** Models often write `type` instead of `kind`, or nest the op under its name; normalize before the strict check. */
const normalizeOp = (o: unknown) => {
  if (!o || typeof o !== 'object' || 'kind' in o) return o;
  const r = o as Record<string, unknown>;
  if (typeof r.type === 'string') { const { type, ...rest } = r; return { kind: type, ...rest }; }
  const keys = Object.keys(r);
  if (keys.length === 1 && OP_KINDS.includes(keys[0]) && r[keys[0]] && typeof r[keys[0]] === 'object') return { kind: keys[0], ...(r[keys[0]] as object) };
  return o;
};

const StrictOperation = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('reassign'), issueKey: z.string(), toTeamId: z.string(), ...opBase }),
  z.object({ kind: z.literal('changeDueDate'), issueKey: z.string(), dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), ...opBase }),
  z.object({ kind: z.literal('moveSprint'), issueKey: z.string(), sprintId: z.number().int(), ...opBase }),
  z.object({ kind: z.literal('descope'), issueKey: z.string(), ...opBase }),
  z.object({ kind: z.literal('addLink'), fromKey: z.string(), toKey: z.string(), linkType: z.string(), ...opBase }),
  z.object({ kind: z.literal('createIssue'), projectKey: z.string(), summary: z.string(), description: z.string().default(''), ...opBase }),
]);
export const OperationSchema = z.preprocess(normalizeOp, StrictOperation);

export const DealDraftSchema = z.object({
  summary: z.string().min(1),
  operations: z.array(OperationSchema).max(20),
  respects: z.array(z.string()).default([]),
  overrides: z.array(z.object({ decisionId: z.string(), justification: z.string() })).default([]),
  citations: DraftEvidence.default([]),
});

export const ResponseSchema = z.object({ accept: z.boolean(), content: z.string().min(1), citations: DraftEvidence.default([]) });
