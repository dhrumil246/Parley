import type { Deal, Decision, Operation, Team } from '../types';
import type { JiraClient } from '../../platform/jira';
import type { Sql } from '../../platform/sql';
import { randomUUID } from 'node:crypto';
import { claimDeal, getDeal, releaseDeal, saveDeal } from '../../db/deals';
import { upsertDecision } from '../../db/decisions';
import { describeOp } from './protocol';
import { opIssueKeys } from './validator';

export interface JiraRequest { method: 'PUT' | 'POST'; path: string; body: unknown }

const enc = encodeURIComponent;
const adf = (text: string) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });

export function planOperation(op: Operation, teams: Team[]): JiraRequest[] {
  switch (op.kind) {
    case 'changeDueDate': return [{ method: 'PUT', path: `/rest/api/3/issue/${enc(op.issueKey)}`, body: { fields: { duedate: op.dueDate } } }];
    case 'moveSprint': return [{ method: 'POST', path: `/rest/agile/1.0/sprint/${op.sprintId}/issue`, body: { issues: [op.issueKey] } }];
    // Descoping never deletes or transitions — it labels, so a human can undo it.
    case 'descope': return [{ method: 'PUT', path: `/rest/api/3/issue/${enc(op.issueKey)}`, body: { update: { labels: [{ add: 'parley-descoped' }] } } }];
    case 'addLink': return [{ method: 'POST', path: '/rest/api/3/issueLink', body: { type: { name: op.linkType }, outwardIssue: { key: op.fromKey }, inwardIssue: { key: op.toKey } } }];
    case 'createIssue': return [{ method: 'POST', path: '/rest/api/3/issue',
      body: { fields: { project: { key: op.projectKey }, summary: op.summary, issuetype: { name: 'Task' }, description: adf(`${op.description}\n\nCreated by a Parley deal: ${op.rationale}`) } } }];
    // ponytail: reassign = team label + comment; moving issues across projects needs the bulk-move API and a human eye.
    case 'reassign': {
      const team = teams.find((t) => t.id === op.toTeamId);
      return [
        { method: 'PUT', path: `/rest/api/3/issue/${enc(op.issueKey)}`, body: { update: { labels: [{ add: `parley-team-${op.toTeamId}` }] } } },
        { method: 'POST', path: `/rest/api/3/issue/${enc(op.issueKey)}/comment`, body: { body: adf(`Parley deal: reassigned to ${team?.name ?? op.toTeamId}. ${op.rationale}`) } },
      ];
    }
  }
}

/** createIssue is checked against its project key; everything else against each touched issue. */
export async function preflight(deal: Pick<Deal, 'operations'>, canEdit: (key: string) => Promise<boolean>): Promise<{ ok: boolean; blocked: string[] }> {
  const keys = [...new Set(deal.operations.flatMap((o) => (o.kind === 'createIssue' ? [o.projectKey] : opIssueKeys(o))))];
  const checks = await Promise.all(keys.map((k) => canEdit(k).catch(() => false)));
  const blocked = keys.filter((_, i) => !checks[i]);
  return { ok: blocked.length === 0, blocked };
}

/**
 * `jira` MUST be the approver's asUser client: Jira then enforces their rights on every write (sprints, boards, links),
 * and preflight is only an early, all-or-nothing check on the issues themselves.
 */
export async function applyDeal(dealId: string, deps: {
  sql: Sql; jira: JiraClient; teams: Team[]; canEdit: (key: string) => Promise<boolean>; approverId: string; newId: () => string;
}): Promise<{ status: 'applied' | 'blocked' | 'invalid' | 'not_found'; blocked?: string[]; results?: { op: number; ok: boolean; error?: string }[] }> {
  const deal = await getDeal(deps.sql, dealId);
  if (!deal) return { status: 'not_found' };
  if (deal.status === 'invalid' || deal.errors.length || deal.status === 'approved' || deal.status === 'rejected') return { status: 'invalid' };
  if (!(await claimDeal(deps.sql, deal.id, randomUUID().replace(/-/g, '')))) return { status: 'invalid' }; // someone else is applying or applied it
  const pre = await preflight(deal, deps.canEdit);
  if (!pre.ok) { await releaseDeal(deps.sql, deal); return { status: 'blocked', blocked: pre.blocked }; }

  const results: { op: number; ok: boolean; error?: string }[] = [];
  for (const [i, op] of deal.operations.entries()) {
    try {
      for (const r of planOperation(op, deps.teams)) await (r.method === 'PUT' ? deps.jira.put(r.path, r.body) : deps.jira.post(r.path, r.body));
      results.push({ op: i, ok: true });
    } catch (e) {
      results.push({ op: i, ok: false, error: (e as Error).message });
    }
  }
  await saveDeal(deps.sql, { ...deal, status: 'approved' });
  const decision: Decision = {
    id: deps.newId(), title: `Summit deal: ${deal.operations.map(describeOp).slice(0, 2).join('; ')}${deal.operations.length > 2 ? '…' : ''}`,
    statement: deal.operations.map(describeOp).join('; '), rationale: deal.operations.map((o) => o.rationale).filter(Boolean).join(' '),
    decidedBy: deps.approverId, decidedAt: new Date().toISOString().slice(0, 10), status: 'active',
    sourceRef: { type: 'decision', key: deal.id }, sourceVersion: 'approved', confidence: 1, supersedesId: null,
    alternativesRejected: [], affectedKeys: [...new Set(deal.operations.flatMap(opIssueKeys))],
    evidence: deal.operations.flatMap((o) => o.evidence),
  };
  await upsertDecision(deps.sql, decision);
  return { status: 'applied', results };
}
