import { useCallback, useEffect, useState } from 'react';
import { call, onSummitSignal } from './api';
import { Cites, Empty, ErrorNote, type Ref } from './ui';
import { DealCard, type Deal } from './DealCard';

type Turn = { round: number; speaker: string; kind: string; content: string; citations: Ref[] };
type SummitRec = { id: string; status: string; trigger: string; createdAt: string; agenda: { id: string; description: string }[] };
type Detail = { summit: SummitRec; turns: Turn[]; deal: Deal | null };

const STATUS: Record<string, string> = {
  queued: 'Waiting to start', running: 'In session', done: 'Concluded', failed: 'Stopped by an error',
  budget_exhausted: "Paused: today's AI budget is used up", no_conflicts: 'No conflicts found',
};
const live = (s?: string) => s === 'queued' || s === 'running';

export function Summit() {
  const [list, setList] = useState<SummitRec[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const [pending, setPending] = useState<{ id: string; summitId: string }[]>([]);
  const loadList = useCallback(() => {
    call<{ id: string; summitId: string }[]>('pendingDeals').then(setPending, () => setPending([]));
    return call<SummitRec[]>('listSummits').then((l) => { setList(l); setSel((s) => s ?? l[0]?.id ?? null); }, setError);
  }, []);
  const loadDetail = useCallback(() => { if (sel) call<Detail>('getSummit', { id: sel }).then(setDetail, setError); }, [sel]);
  useEffect(() => { loadList(); }, [loadList]);
  useEffect(() => { setDetail(null); loadDetail(); }, [loadDetail]);
  useEffect(() => (sel && (!detail || live(detail.summit?.status)) ? onSummitSignal(sel, loadDetail) : undefined), [sel, detail?.summit?.status, loadDetail]);

  const start = async () => {
    setBusy(true); setError(null);
    try {
      const r = await call<{ summitId: string; conflicts: unknown[] }>('startSummit');
      await loadList(); setSel(r.summitId);
    } catch (e) { setError(e); } finally { setBusy(false); }
  };

  return (
    <div className="summit">
      <aside className="rail">
        <button className="primary" onClick={start} disabled={busy}>{busy ? 'Checking the plan…' : 'Convene a summit'}</button>
        <ErrorNote error={error} />
        {pending.length > 0 && (
          <button className="awaiting" onClick={() => setSel(pending[0].summitId)}>
            {pending.length} {pending.length === 1 ? 'deal' : 'deals'} awaiting approval
          </button>
        )}
        <ol className="history">
          {list.map((s) => (
            <li key={s.id}>
              <button className={s.id === sel ? 'on' : ''} onClick={() => setSel(s.id)}>
                <span>{new Date(s.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                <small className={`st st-${s.status}`}>{STATUS[s.status] ?? s.status}</small>
              </button>
            </li>
          ))}
        </ol>
      </aside>
      <section className="session">
        {!sel && <Empty title="No summits yet">
          <p>Parley forecasts every team's epics, finds where plans collide, and has each team's delegate negotiate a fix you can approve.</p>
        </Empty>}
        {sel && !detail && <p className="muted">Loading…</p>}
        {detail && <Transcript d={detail} onChange={() => { loadDetail(); loadList(); }} />}
      </section>
    </div>
  );
}

function Transcript({ d, onChange }: { d: Detail; onChange: () => void }) {
  const delegates = [...new Set(d.turns.map((t) => t.speaker).filter((s) => s.endsWith(' delegate')))];
  return (
    <>
      <header className="session-head">
        <h2>{STATUS[d.summit.status] ?? d.summit.status}</h2>
        {d.summit.agenda.length > 0 && (
          <div className="agenda"><h3>On the table</h3><ul>{d.summit.agenda.map((c) => <li key={c.id}>{c.description}</li>)}</ul></div>
        )}
      </header>
      <ol className="table" aria-live="polite">
        {d.turns.map((t, i) => {
          const slot = delegates.indexOf(t.speaker);
          const side = t.kind === 'system' ? 'note' : slot < 0 ? 'chair' : slot % 2 ? 'right' : 'left';
          return (
            <li key={i} className={`turn ${side} k-${t.kind}`} style={slot >= 0 ? { ['--team' as string]: `var(--ds-chart-categorical-${(slot % 8) + 1}, ${FALLBACK[slot % FALLBACK.length]})` } : undefined}>
              {t.kind !== 'system' && <div className="who">{t.speaker}<span>{VERB[t.kind] ?? t.kind}</span></div>}
              <p>{t.content}</p>
              <Cites refs={t.citations} />
            </li>
          );
        })}
        {live(d.summit.status) && <li className="turn note typing">Delegates are deliberating…</li>}
      </ol>
      {d.deal && <DealCard deal={d.deal} onChange={onChange} />}
    </>
  );
}
const FALLBACK = ['#2898bd', '#5e4db2', '#e56910', '#943d73', '#09326c', '#8f7ee7', '#50253f', '#a54800'];
const VERB: Record<string, string> = { position: 'states a position', proposal: 'proposes a deal', counter: 'counters', accept: 'accepts' };
