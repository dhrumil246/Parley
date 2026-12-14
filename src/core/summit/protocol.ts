import type { Conflict, Deal, Decision, EvidenceRef, ForecastSummary, Team, Turn, WorkBucket } from '../types';
import type { Llm } from '../../platform/llm';
import type { Sql } from '../../platform/sql';
import type { Publisher } from '../../platform/realtime';
import type { Enqueuer } from '../../platform/queue';
import { Budget, BudgetExhausted } from '../budget';
import { completeJson } from '../llmJson';
import { verifyCitations, type CitationResolver } from '../citations';
import { simulate } from '../forecast/montecarlo';
import { validateDeal, scoreDeal } from './validator';
import { DealDraftSchema, PositionSchema, ResponseSchema } from '../schemas';
import { CHAIR_SYSTEM, POSITION_FORMAT, RESPONSE_FORMAT, contextBlock, dealText, delegateSystem, repairPrompt, transcriptBlock } from './prompts';
import { appendTurn, listTurns, updateSummitStatus, type SummitStatus } from '../../db/summits';
import { saveDeal } from '../../db/deals';

export type Phase = 'positions' | 'proposal' | 'counter' | 'validate' | 'score' | 'done';
export interface SummitState {
  summitId: string; phase: Phase; round: number; maxCounterRounds: number; agenda: Conflict[];
  teamIds: string[]; constraints: string[]; draftDeal: Deal | null; acceptedBy: string[];
}
export interface SummitContext { teams: Team[]; buckets: WorkBucket[]; samplesByTeam: Record<string, number[]>; decisions: Decision[]; estimated: boolean; growthByBucket?: Record<string, number[]> }
export interface SummitDeps {
  llm: Llm; budget: Budget; resolver: CitationResolver; sql: Sql; publish: Publisher; queue: Enqueuer;
  loadContext: () => Promise<SummitContext>; issueExists: (key: string) => Promise<boolean>; newId: () => string; today: string;
}

export function initialState(summitId: string, agenda: Conflict[], maxCounterRounds = 3): SummitState {
  return { summitId, phase: 'positions', round: 0, maxCounterRounds, agenda, teamIds: [...new Set(agenda.flatMap((c) => c.teamIds))],
    constraints: [], draftDeal: null, acceptedBy: [] };
}

const SMART = 1500;

/** Runs exactly one phase. Every turn is verified, persisted and published on `summit:{id}`. */
export async function step(state: SummitState, deps: SummitDeps): Promise<SummitState> {
  let known: Decision[] = []; // set once context loads; ids in turns become titles readers recognise
  const named = (text: string) => known.reduce((acc, d) =>
    acc.replace(new RegExp(`\\[?\\b${d.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b\\]?`, 'g'), () => `"${d.title}"`), text);
  const say = async (t: Omit<Turn, 'summitId'>) => {
    const { valid, dropped } = await verifyCitations(t.citations, deps.resolver);
    const citations = valid.map((c) => { const d = c.type === 'decision' ? known.find((x) => x.id === c.key) : undefined; return d ? { ...c, title: d.title } : c; });
    const turn: Turn = { ...t, content: named(t.content), summitId: state.summitId, citations };
    await appendTurn(deps.sql, turn);
    await deps.publish.publish(`summit:${state.summitId}`, { summitId: turn.summitId, round: turn.round, kind: turn.kind });
    if (dropped.length) await sys(`${dropped.length} unsupported citation${dropped.length > 1 ? 's' : ''} removed from ${t.speaker}.`, t.round);
  };
  const sys = async (content: string, round = state.round) => {
    const turn: Turn = { summitId: state.summitId, round, speaker: 'Parley', kind: 'system', content, citations: [] };
    await appendTurn(deps.sql, turn);
    await deps.publish.publish(`summit:${state.summitId}`, { summitId: turn.summitId, round: turn.round, kind: turn.kind });
  };
  const finish = async (status: SummitStatus, message?: string): Promise<SummitState> => {
    if (message) await sys(message);
    await updateSummitStatus(deps.sql, state.summitId, status);
    return { ...state, phase: 'done' };
  };

  try {
    if (state.phase === 'positions' && state.agenda.length === 0) return await finish('no_conflicts', 'No cross-team conflicts found. Nothing to negotiate.');
    const ctx = await deps.loadContext();
    known = ctx.decisions;
    const forecast = simulate(ctx.buckets, ctx.samplesByTeam, { startDate: deps.today, estimated: ctx.estimated, growthByBucket: ctx.growthByBucket });
    const teamOf = (id: string) => ctx.teams.find((t) => t.id === id)!;
    const transcript = async () => (await listTurns(deps.sql, state.summitId)).filter((t) => t.kind !== 'system')
      .map((t) => `${t.speaker} (${t.kind}): ${t.content}`).join('\n');
    const block = (focusTeamId?: string) => contextBlock({ agenda: state.agenda, teams: ctx.teams, buckets: ctx.buckets, forecast, decisions: ctx.decisions, focusTeamId });

    switch (state.phase) {
      case 'positions': {
        await updateSummitStatus(deps.sql, state.summitId, 'running');
        const touched = new Set(state.agenda.flatMap((c) => c.bucketIds.flatMap((id) => [id, ...(ctx.buckets.find((b) => b.id === id)?.issueKeys ?? [])])));
        const constraints = ctx.decisions.filter((d) => d.status === 'active' && d.affectedKeys.some((k) => touched.has(k))).map((d) => d.id);
        for (const id of state.teamIds) {
          const team = teamOf(id);
          const p = await completeJson(deps.llm, { tier: 'smart', system: delegateSystem(team), maxTokens: SMART,
            messages: [{ role: 'user', content: `${block(id)}\nState your opening position. ${POSITION_FORMAT}` }] }, PositionSchema, deps.budget);
          if (!p) { await sys(`${team.name} delegate gave no usable answer.`); continue; }
          const extra = [p.needs.length && `Needs: ${p.needs.join('; ')}`, p.offers.length && `Offers: ${p.offers.join('; ')}`, p.redLines.length && `Red lines: ${p.redLines.join('; ')}`].filter(Boolean);
          await say({ round: 0, speaker: `${team.name} delegate`, kind: 'position', content: [p.content, ...extra].join('\n'), citations: p.citations });
        }
        return { ...state, phase: 'proposal', constraints };
      }

      case 'proposal': {
        const deal = await draft(`${block()}\n${transcriptBlock(await transcript())}\nDraft the deal.`, null);
        if (!deal) return await finish('failed', 'The chair could not produce a valid deal.');
        return { ...state, phase: 'counter', round: 1, draftDeal: deal, acceptedBy: [] };
      }

      case 'counter': {
        const deal = state.draftDeal!;
        const acceptedBy: string[] = [];
        for (const id of state.teamIds) {
          const team = teamOf(id);
          const r = await completeJson(deps.llm, { tier: 'smart', system: delegateSystem(team), maxTokens: SMART,
            messages: [{ role: 'user', content: `${block(id)}\n${transcriptBlock(await transcript(), dealText(deal))}\nAccept or counter. ${RESPONSE_FORMAT}` }] },
            ResponseSchema, deps.budget);
          if (!r) { await sys(`${team.name} delegate gave no usable answer; counted as a counter.`); continue; }
          if (r.accept) acceptedBy.push(id);
          await say({ round: state.round, speaker: `${team.name} delegate`, kind: r.accept ? 'accept' : 'counter', content: r.content, citations: r.citations });
        }
        if (acceptedBy.length === state.teamIds.length) return { ...state, phase: 'validate', acceptedBy };
        if (state.round >= state.maxCounterRounds) {
          const contested: Deal = { ...deal, status: 'contested' };
          await saveDeal(deps.sql, contested);
          await sys(`No consensus after ${state.round} rounds. The chair's last proposal goes to humans as a contested deal.`);
          return { ...state, phase: 'validate', acceptedBy, draftDeal: contested };
        }
        const revised = await draft(`${block()}\n${transcriptBlock(await transcript(), dealText(deal))}\nRevise the deal to address the counters.`, deal, state.round + 1);
        return { ...state, round: state.round + 1, acceptedBy, draftDeal: revised ?? deal };
      }

      case 'validate': {
        let deal = state.draftDeal!;
        const vctx = { teams: ctx.teams, buckets: ctx.buckets, decisions: ctx.decisions, resolver: deps.resolver, issueExists: deps.issueExists, today: deps.today };
        let errors = await validateDeal(deal, vctx);
        if (errors.length) {
          await sys(`Validation found ${errors.length} problem(s); the chair gets one repair attempt.`);
          const repaired = await draft(`${block()}\n${transcriptBlock(repairPrompt(deal, errors))}\nReturn the corrected deal.`, deal);
          if (repaired) { deal = repaired; errors = await validateDeal(deal, vctx); }
        }
        // Errors always win: a contested deal that also fails validation must not look approvable.
        const status = errors.length ? 'invalid' : state.draftDeal!.status === 'contested' ? 'contested' : 'proposed';
        deal = { ...deal, errors, status };
        await saveDeal(deps.sql, deal);
        await sys(errors.length ? `Deal has ${errors.length} unresolved problem(s): ${errors.map((e) => e.code).join(', ')}.` : 'Deal passed validation.');
        return { ...state, phase: 'score', draftDeal: deal };
      }

      case 'score': {
        const deal = state.draftDeal!;
        const { before, after } = scoreDeal(deal, ctx.buckets, ctx.samplesByTeam, ctx.teams, deps.today, ctx.estimated, ctx.growthByBucket);
        const scored: Deal = { ...deal, forecastBefore: before, forecastAfter: after };
        await saveDeal(deps.sql, scored);
        const s = await finish('done', `Deal ready for approval. Expected slips ${fmt(before)} → ${fmt(after)}${after.estimated ? ' (estimated)' : ''}.`);
        return { ...s, draftDeal: scored };
      }

      case 'done': return state;
    }
  } catch (e) {
    if (e instanceof BudgetExhausted) return await finish('budget_exhausted', 'Summit stopped: the daily AI budget is used up. Raise the cap in Settings or try tomorrow.');
    await finish('failed', `Summit failed: ${(e as Error).message}`);
    return { ...state, phase: 'done' };
  }

  async function draft(prompt: string, prev: Deal | null, round = prev ? state.round : 1): Promise<Deal | null> {
    const d = await completeJson(deps.llm, { tier: 'smart', system: CHAIR_SYSTEM, maxTokens: 4000, messages: [{ role: 'user', content: prompt }] }, DealDraftSchema, deps.budget);
    if (!d) return null;
    const deal: Deal = { id: prev?.id ?? deps.newId(), summitId: state.summitId, operations: d.operations, respects: d.respects, overrides: d.overrides,
      forecastBefore: null, forecastAfter: null, status: prev?.status === 'contested' ? 'contested' : 'proposed', errors: [] };
    await saveDeal(deps.sql, deal);
    const opLines = d.operations.map((o) => `• ${describeOp(o)} — ${o.rationale}`).join('\n');
    await say({ round, speaker: 'Chair', kind: 'proposal', content: `${d.summary}\n${opLines}`, citations: [...d.citations, ...d.operations.flatMap((o) => o.evidence)] as EvidenceRef[] });
    return deal;
  }
}

const fmt = (f: ForecastSummary) => f.expectedSlips.toFixed(1);

export function describeOp(o: Deal['operations'][number]): string {
  switch (o.kind) {
    case 'reassign': return `Move ${o.issueKey} to team ${o.toTeamId}`;
    case 'changeDueDate': return `${o.issueKey} due → ${o.dueDate}`;
    case 'moveSprint': return `${o.issueKey} → sprint ${o.sprintId}`;
    case 'descope': return `Descope ${o.issueKey}`;
    case 'addLink': return `${o.fromKey} ${o.linkType} ${o.toKey}`;
    case 'createIssue': return `New ${o.projectKey} issue: ${o.summary}`;
  }
}

/** Queue consumer body: one phase per event, re-enqueue until done. */
export async function runSummitEvent(state: SummitState, deps: SummitDeps): Promise<SummitState> {
  const next = await step(state, deps);
  if (next.phase !== 'done') await deps.queue.push('summit-round', next);
  return next;
}
