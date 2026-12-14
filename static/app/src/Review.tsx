import { useCallback, useEffect, useState } from 'react';
import { call, onSummitSignal } from './api';
import { change, pct, type Op } from './format';
import { Cites, Dot, Empty, ErrorNote, IssueKey, Pill, ago, useCtx, useTeamColor, type Ref, type Tone } from './ui';

type Turn = { round: number; speaker: string; kind: string; content: string; citations: Ref[] };
type Conflict = { id: string; description: string };
type SummitRow = { id: string; status: string; trigger: string; createdAt: string; agenda: Conflict[]; dealStatus?: string | null; changes?: number };
type Forecast = { buckets: { bucketId: string; pSlip: number; p85Finish: string }[]; expectedSlips: number; estimated: boolean };
export type Deal = {
  id: string; status: string; operations: (Op & { evidence: Ref[] })[]; errors: { code: string; message: string }[];
  forecastBefore: Forecast | null; forecastAfter: Forecast | null; respects: string[]; overrides: { decisionId: string; justification: string }[];
};
type Detail = { summit: SummitRow; turns: Turn[]; deal: Deal | null };
type Result = { status: string; blocked?: string[]; results?: { op: number; ok: boolean; error?: string }[] };

const live = (s?: string) => s === 'queued' || s === 'running';
const open = (d?: string | null) => d === 'proposed' || d === 'contested';

/** One status per summit, from its own state and its deal's. */
function state(s: { status: string; dealStatus?: string | null }): [string, Tone] {
  if (s.status === 'queued') return ['Starting', 'info'];
  if (s.status === 'running') return ['Negotiating', 'info'];
  if (s.status === 'failed') return ['Failed', 'danger'];
  if (s.status === 'budget_exhausted') return ['Paused: budget used', 'attention'];
  if (s.status === 'no_conflicts') return ['No conflicts', 'neutral'];
  switch (s.dealStatus) {
    case 'proposed': return ['Needs review', 'attention'];
    case 'contested': return ['Contested', 'attention'];
    case 'approved': return ['Applied', 'success'];
    case 'rejected': return ['Rejected', 'neutral'];
    case 'invalid': return ['Blocked', 'danger'];
    default: return s.dealStatus?.startsWith('applying') ? ['Applying', 'info'] : ['No deal', 'neutral'];
  }
}
const titleOf = (s: SummitRow) => s.agenda[0]?.description ?? (s.status === 'no_conflicts' ? 'Plans checked, no conflicts' : 'Summit');

export function Review({ onChange }: { onChange: () => void }) {
  const [list, setList] = useState<SummitRow[] | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const loadList = useCallback(() => call<SummitRow[]>('listSummits')
    .then((l) => { setList(l); setSel((s) => s ?? (l.find((x) => open(x.dealStatus)) ?? l[0])?.id ?? null); }, setError), []);
  useEffect(() => { loadList(); }, [loadList]);

  const start = async () => {
    setBusy(true); setError(null);
    try { const r = await call<{ summitId: string }>('startSummit'); await loadList(); setSel(r.summitId); onChange(); }
    catch (e) { setError(e); } finally { setBusy(false); }
  };
  const changed = () => { loadList(); onChange(); };

  return (
    <div className="split">
      <aside className="list-pane" aria-label="Summits">
        <div className="pane-head">
          <h2>Summits</h2>
          <button className="primary" onClick={start} disabled={busy}>{busy ? 'Checking plans…' : 'Run summit'}</button>
        </div>
        <ErrorNote error={error} />
        {list && !list.length && <p className="muted pad">No summits yet. Run one to check every team's epics for collisions.</p>}
        <ul className="rows">
          {list?.map((s) => {
            const [label, tone] = state(s);
            return (
              <li key={s.id}>
                <button className={`row ${s.id === sel ? 'on' : ''}`} onClick={() => setSel(s.id)} aria-current={s.id === sel}>
                  <span className="row-title">{titleOf(s)}</span>
                  <span className="row-meta"><Pill tone={tone}>{label}</Pill>
                    <span>{ago(s.createdAt)}</span>{s.trigger === 'scheduled' && <span>nightly</span>}
                    {s.agenda.length > 1 && <span>{s.agenda.length} conflicts</span>}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>
      <section className="detail-pane">
        {!sel && list?.length === 0 && <Empty title="Nothing to review">
          <p>Run a summit: Parley forecasts each team's epics, finds where they collide, and the team delegates negotiate changes you review here before anything touches Jira.</p>
        </Empty>}
        {sel && <SummitView key={sel} id={sel} onChange={changed} />}
      </section>
    </div>
  );
}

function SummitView({ id, onChange }: { id: string; onChange: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [tab, setTab] = useState<'changes' | 'log' | 'forecast' | null>(null);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const load = useCallback(() => call<Detail>('getSummit', { id }).then(setD, setError), [id]);
  useEffect(() => { load(); call<{ id: string; title: string }[]>('listDecisions').then((l) => setTitles(Object.fromEntries(l.map((x) => [x.id, x.title]))), () => {}); }, [load]);
  useEffect(() => (d && !live(d.summit.status) ? undefined : onSummitSignal(id, load)), [id, d?.summit.status, load]);

  if (error) return <ErrorNote error={error} />;
  if (!d) return <div className="skeleton" aria-label="Loading summit"><i /><i /><i /></div>;
  const s = { ...d.summit, dealStatus: d.deal?.status ?? null };
  const [label, tone] = state(s);
  const shown = tab ?? (d.deal ? 'changes' : 'log');
  const deal = d.deal;
  return (
    <div className="summit-view">
      <header className="detail-head">
        <h1>{titleOf(d.summit)}</h1>
        <p className="meta"><Pill tone={tone}>{label}</Pill>
          <span>{d.summit.trigger === 'scheduled' ? 'Nightly run' : 'Run manually'} {ago(d.summit.createdAt)}</span>
          <span>{d.turns.filter((t) => t.kind !== 'system').length} turns</span></p>
        {d.summit.agenda.length > 1 && (
          <div className="conflicts"><h2>{d.summit.agenda.length === 1 ? 'Conflict' : `${d.summit.agenda.length} conflicts`}</h2>
            <ul>{d.summit.agenda.map((c) => <li key={c.id}>{c.description}</li>)}</ul></div>
        )}
      </header>

      {deal && <section className="review-box"><Checks deal={deal} titles={titles} /><ReviewBar deal={deal} onDone={() => { load(); onChange(); }} /></section>}

      <nav className="subtabs" role="tablist">
        {deal && <button role="tab" aria-selected={shown === 'changes'} onClick={() => setTab('changes')}>Changes <span className="count">{deal.operations.length}</span></button>}
        <button role="tab" aria-selected={shown === 'log'} onClick={() => setTab('log')}>Negotiation <span className="count">{d.turns.filter((t) => t.kind !== 'system').length}</span></button>
        {deal?.forecastBefore && deal.forecastAfter && <button role="tab" aria-selected={shown === 'forecast'} onClick={() => setTab('forecast')}>Forecast impact</button>}
      </nav>

      {shown === 'changes' && deal && <Changes deal={deal} />}
      {shown === 'log' && <Log turns={d.turns} running={live(d.summit.status)} />}
      {shown === 'forecast' && deal?.forecastBefore && deal.forecastAfter && <Impact before={deal.forecastBefore} after={deal.forecastAfter} />}

    </div>
  );
}

function Checks({ deal, titles }: { deal: Deal; titles: Record<string, string> }) {
  const b = deal.forecastBefore, a = deal.forecastAfter;
  const name = (id: string) => (titles[id] ? `“${titles[id]}”` : 'a decision you cannot see');
  return (
    <ul className="checks" aria-label="Checks">
      {deal.errors.length
        ? deal.errors.map((e, i) => <li key={i} className="bad"><span aria-hidden>✕</span>{e.message}</li>)
        : <li className="ok"><span aria-hidden>✓</span>Every issue exists, every citation resolves, capacity holds</li>}
      {deal.respects.length > 0 && <li className="ok"><span aria-hidden>✓</span>Respects {deal.respects.map(name).join(', ')}</li>}
      {deal.overrides.map((o) => <li key={o.decisionId} className="warn"><span aria-hidden>!</span><span>Overrides {name(o.decisionId)}: {o.justification}</span></li>)}
      {b && a && <li className={a.expectedSlips < b.expectedSlips - 0.05 ? 'ok' : 'neutral'}><span aria-hidden>{a.expectedSlips < b.expectedSlips - 0.05 ? '↓' : '='}</span>
        <span>Expected slips <b className="num">{b.expectedSlips.toFixed(1)} → {a.expectedSlips.toFixed(1)}</b>
        {(b.estimated || a.estimated) && <span className="muted"> (some team pace estimated from capacity)</span>}</span></li>}
    </ul>
  );
}

function Changes({ deal }: { deal: Deal }) {
  const { teams } = useCtx();
  const team = (id: string) => teams.find((t) => t.id === id)?.name ?? id;
  return (
    <ol className="changes">
      {deal.operations.map((o, i) => {
        const c = change(o, team);
        return (
          <li key={i} className={c.sign === '-' ? 'del' : 'add'}>
            <span className="sign" aria-label={c.sign === '-' ? 'removes' : 'adds'}>{c.sign === '-' ? '−' : '+'}</span>
            <span className="target">{c.isNew ? <span className="key">{c.key}</span> : <IssueKey k={c.key} />}</span>
            <div className="what">
              <p className="line">{o.kind === 'addLink' ? <>{o.linkType.toLowerCase()} <IssueKey k={o.toKey} /></> : c.text}</p>
              <p className="why">{o.rationale}</p>
              <Cites refs={o.evidence} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const VERB: Record<string, string> = { position: 'position', proposal: 'proposal', counter: 'counter', accept: 'accepts' };
function Log({ turns, running }: { turns: Turn[]; running: boolean }) {
  const color = useTeamColor();
  return (
    <ol className="log" aria-live="polite">
      {turns.map((t, i) => t.kind === 'system'
        ? <li key={i} className="log-note">{t.content}</li>
        : (
          <li key={i} className={`log-turn k-${t.kind}`}>
            <span className="round">{i === 0 || turns[i - 1].round !== t.round ? `R${t.round + 1}` : ''}</span>
            <div>
              <p className="who"><Dot color={t.speaker === 'Chair' ? null : color(t.speaker)} />{t.speaker}<span className={`verb v-${t.kind}`}>{VERB[t.kind] ?? t.kind}</span></p>
              <p className="said">{t.content}</p>
              <Cites refs={t.citations} />
            </div>
          </li>
        ))}
      {running && <li className="log-note live">Delegates are negotiating. New turns appear here as they happen.</li>}
    </ol>
  );
}

function Impact({ before, after }: { before: Forecast; after: Forecast }) {
  const rows = before.buckets.map((x) => ({ id: x.bucketId, b: x.pSlip, a: after.buckets.find((y) => y.bucketId === x.bucketId)?.pSlip ?? x.pSlip }));
  return (
    <table className="grid">
      <thead><tr><th>Epic</th><th>Chance of slipping</th><th className="r">Before</th><th className="r">After</th><th className="r">Change</th></tr></thead>
      <tbody>{rows.map((r) => {
        const delta = Math.round((r.a - r.b) * 100);
        return (
          <tr key={r.id}>
            <td><IssueKey k={r.id} /></td>
            <td><span className="bar" aria-hidden><i className="b" style={{ width: pct(r.b) }} /><i className="a" style={{ width: pct(r.a) }} /></span></td>
            <td className="r num">{pct(r.b)}</td><td className="r num">{pct(r.a)}</td>
            <td className={`r num ${delta < 0 ? 'good' : delta > 0 ? 'bad' : ''}`}>{delta > 0 ? '+' : ''}{delta} pts</td>
          </tr>);
      })}</tbody>
    </table>
  );
}

const MSG: Record<string, string> = {
  applied: 'Applied. The changes are in Jira.', rejected: 'Rejected. Nothing in Jira changed.',
  blocked: 'You need edit access to:', invalid: 'This deal can no longer be approved.', not_found: 'This deal no longer exists.',
};
function ReviewBar({ deal, onDone }: { deal: Deal; onDone: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<unknown>(null);
  const act = async (name: 'approveDeal' | 'rejectDeal') => {
    setBusy(name); setError(null);
    try { setResult(await call<Result>(name, { dealId: deal.id })); onDone(); } catch (e) { setError(e); } finally { setBusy(null); }
  };
  const failed = result?.results?.filter((r) => !r.ok) ?? [];
  const n = deal.operations.length;
  return (
    <footer className="review-bar">
      {result
        ? <p className={`result r-${result.status}`} role="status">{MSG[result.status] ?? result.status} {result.blocked?.join(', ')}
            {failed.length > 0 && ` ${failed.length} change${failed.length > 1 ? 's' : ''} failed: ${failed.map((f) => f.error).join('; ')}`}</p>
        : open(deal.status)
          ? <>
              <button className="primary" disabled={!!busy || deal.errors.length > 0} onClick={() => act('approveDeal')}>
                {busy === 'approveDeal' ? 'Applying…' : `Approve and apply ${n} change${n === 1 ? '' : 's'}`}</button>
              <button disabled={!!busy} onClick={() => act('rejectDeal')}>{busy === 'rejectDeal' ? 'Rejecting…' : 'Reject'}</button>
              <span className="muted">{deal.errors.length ? 'Fix the failing checks first.' : 'Applies as you, with your Jira permissions.'}</span>
            </>
          : <p className="muted">{deal.status === 'approved' ? 'Applied to Jira.' : deal.status === 'rejected' ? 'Rejected. Nothing in Jira changed.' : 'This deal can no longer be approved.'}</p>}
      <ErrorNote error={error} />
    </footer>
  );
}
