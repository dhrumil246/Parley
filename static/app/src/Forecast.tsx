import { useEffect, useState } from 'react';
import { call } from './api';
import { pct } from './format';
import { Dot, Empty, ErrorNote, IssueKey, useTeamColor } from './ui';

type BucketForecast = { bucketId: string; pSlip: number; p50Finish: string; p85Finish: string };
type Summary = { buckets: BucketForecast[]; expectedSlips: number };
type F = {
  forecast: Summary;
  conflicts: { id: string; description: string }[];
  buckets: { id: string; teamId: string; title: string; targetDate: string; remaining: number }[];
  teams: { id: string; name: string }[]; estimated: boolean;
};
type WhatIfResult = { before: Summary; after: Summary };
type Backtest = { n: number; hitRate: number; brier: number; baseRate: number; calibration: { bin: string; predicted: number; observed: number; count: number }[] };

const t = (d: string) => Date.parse(d);
const short = (d: string) => new Date(d).toLocaleDateString([], { month: 'short', day: 'numeric' });
const risk = (p: number) => (p >= 0.6 ? 'high' : p >= 0.3 ? 'mid' : 'low');
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);

export function Forecast() {
  const [f, setF] = useState<F | null>(null);
  const [team, setTeam] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const color = useTeamColor();

  // What-if: one lever on one epic, re-simulated with the same random draws.
  const [epicId, setEpicId] = useState('');
  const [dueWeeks, setDueWeeks] = useState(0);
  const [deScope, setDeScope] = useState(0);
  const [pace, setPace] = useState(1);
  const [ignoreBlockers, setIgnoreBlockers] = useState(false);
  const [sim, setSim] = useState<WhatIfResult | null>(null);
  const [simBusy, setSimBusy] = useState(false);
  const [simError, setSimError] = useState<unknown>(null);

  useEffect(() => { call<F>('getForecast').then(setF, setError); }, []);
  useEffect(() => {
    if (f && !epicId && f.buckets.length) {
      const top = [...f.forecast.buckets].sort((a, b) => b.pSlip - a.pSlip)[0];
      if (top) setEpicId(top.bucketId);
    }
  }, [f, epicId]);

  const active = dueWeeks !== 0 || deScope > 0 || pace !== 1 || ignoreBlockers;
  useEffect(() => {
    if (!active || !epicId) { setSim(null); setSimError(null); setSimBusy(false); return; }
    let cancelled = false;
    setSimBusy(true);
    const timer = setTimeout(() => {
      call<WhatIfResult>('whatIfForecast', { epicId, dueWeeks, deScope, paceFactor: pace, ignoreBlockers })
        .then((r) => { if (!cancelled) { setSim(r); setSimError(null); } }, (e) => { if (!cancelled) { setSim(null); setSimError(e); } })
        .finally(() => { if (!cancelled) setSimBusy(false); });
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [active, epicId, dueWeeks, deScope, pace, ignoreBlockers]);

  if (error) return <ErrorNote error={error} />;
  if (!f) return <div className="skeleton" aria-label="Simulating"><i /><i /><i /></div>;
  if (!f.buckets.length) return <Empty title="Nothing to forecast"><p>Add teams in Settings and give their epics a due date. Parley then simulates 2,000 futures from each team's real pace.</p></Empty>;

  const name = (id: string) => f.teams.find((x) => x.id === id)?.name ?? id;
  const rows = f.forecast.buckets
    .map((r) => ({ ...r, b: f.buckets.find((x) => x.id === r.bucketId)! }))
    .filter((r) => r.b && (!team || r.b.teamId === team))
    .sort((a, b) => b.pSlip - a.pSlip);
  const selected = f.buckets.find((b) => b.id === epicId);
  const afterOf = (id: string) => sim?.after.buckets.find((x) => x.bucketId === id);
  const effSlip = (r: (typeof rows)[number]) => afterOf(r.bucketId)?.pSlip ?? r.pSlip;
  const effP50 = (r: (typeof rows)[number]) => afterOf(r.bucketId)?.p50Finish ?? r.p50Finish;
  const effP85 = (r: (typeof rows)[number]) => afterOf(r.bucketId)?.p85Finish ?? r.p85Finish;
  const effDue = (r: (typeof rows)[number]) => (sim && r.b.id === epicId && dueWeeks !== 0 ? addDays(r.b.targetDate, dueWeeks * 7) : r.b.targetDate);
  // One time axis for every row: from today to the latest due date or 85% finish.
  const today = new Date().toISOString().slice(0, 10);
  const lo = t(today);
  const hi = Math.max(...rows.flatMap((r) => [t(effDue(r)), t(effP85(r))]), lo + 864e5 * 14);
  const x = (d: string) => `${Math.min(100, Math.max(0, ((t(d) - lo) / (hi - lo)) * 100))}%`;
  const late = rows.filter((r) => effSlip(r) >= 0.5).length;

  const reset = () => { setDueWeeks(0); setDeScope(0); setPace(1); setIgnoreBlockers(false); };
  const pickEpic = (id: string) => {
    setEpicId(id);
    setDeScope((d) => Math.min(d, f.buckets.find((b) => b.id === id)?.remaining ?? 0));
  };
  const beforeEpic = sim?.before.buckets.find((b) => b.bucketId === epicId);
  const afterEpic = sim?.after.buckets.find((b) => b.bucketId === epicId);
  const delta = beforeEpic && afterEpic ? Math.round((afterEpic.pSlip - beforeEpic.pSlip) * 100) : 0;

  return (
    <div className="forecast">
      <div className="pane-head wide">
        <h2>{late ? `${late} of ${rows.length} epics likely to miss their date` : `All ${rows.length} epics likely on time`}</h2>
        <div className="seg" role="group" aria-label="Team">
          <button aria-pressed={!team} onClick={() => setTeam(null)}>All teams</button>
          {f.teams.map((tm) => <button key={tm.id} aria-pressed={team === tm.id} onClick={() => setTeam(tm.id)}><Dot color={color(tm.id)} />{tm.name}</button>)}
        </div>
      </div>
      <p className="muted">Bars run from the 50% to the 85% likely finish; the line marks the due date. {f.estimated && 'Teams with under four weeks of history use their configured capacity, so treat their bars as estimates.'}</p>

      <section className="whatif" aria-label="What if">
        <div className="whatif-head">
          <h2>What if?</h2>
          <span className="muted">Move one lever and re-run the 2,000 futures with the same random draws.</span>
        </div>
        <div className="whatif-controls">
          <label>Epic
            <select value={epicId} onChange={(e) => pickEpic(e.target.value)}>
              {f.buckets.map((b) => <option key={b.id} value={b.id}>{b.id} — {b.title}</option>)}
            </select>
          </label>
          <label>Due date <span className="whatif-val num">{dueWeeks === 0 ? 'unchanged' : `${dueWeeks > 0 ? '+' : ''}${dueWeeks} wk`}</span>
            <input type="range" min={-2} max={8} step={1} value={dueWeeks} onChange={(e) => setDueWeeks(Number(e.target.value))} />
          </label>
          <label>De-scope <span className="whatif-val num">{deScope} of {selected?.remaining ?? 0} open</span>
            <input type="range" min={0} max={selected?.remaining ?? 0} step={1} value={deScope} disabled={!selected?.remaining} onChange={(e) => setDeScope(Number(e.target.value))} />
          </label>
          <label>Team pace <span className="whatif-val num">{pace === 1 ? 'unchanged' : `×${pace}`}</span>
            <input type="range" min={0.5} max={2} step={0.25} value={pace} onChange={(e) => setPace(Number(e.target.value))} />
          </label>
          <label className="check whatif-check"><input type="checkbox" checked={ignoreBlockers} onChange={(e) => setIgnoreBlockers(e.target.checked)} /> Ignore blockers</label>
          {active && <button onClick={reset}>Reset</button>}
        </div>
        {sim && beforeEpic && afterEpic && (
          <p className="whatif-result" role="status">
            Expected slips <b className="num">{sim.before.expectedSlips.toFixed(1)} → {sim.after.expectedSlips.toFixed(1)}</b>
            <span className="sep">·</span><IssueKey k={epicId} /> slip risk <b className="num">{pct(beforeEpic.pSlip)} → {pct(afterEpic.pSlip)}</b>
            {delta === 0 ? <span className="muted"> (no change)</span> : <span className={delta < 0 ? 'good' : 'bad'}> {delta > 0 ? '+' : ''}{delta} pts</span>}
          </p>
        )}
        {simBusy && <p className="hint">Simulating…</p>}
        <ErrorNote error={simError} />
      </section>

      <table className="grid timeline">
        <thead><tr>
          <th>Epic</th><th>Team</th><th className="r">Open</th><th className="r">Due</th>
          <th className="axis"><span style={{ left: 0 }}>Today</span><span style={{ left: '50%' }}>{short(new Date((lo + hi) / 2).toISOString())}</span><span style={{ right: 0 }}>{short(new Date(hi).toISOString())}</span></th>
          <th className="r">Slip risk</th>
        </tr></thead>
        <tbody>{rows.map((r) => {
          const a = afterOf(r.bucketId);
          return (
            <tr key={r.bucketId}>
              <td><IssueKey k={r.b.id} /> <span className="epic-title">{r.b.title}</span></td>
              <td className="nowrap"><Dot color={color(r.b.teamId)} />{name(r.b.teamId)}</td>
              <td className="r num">{r.b.remaining}</td>
              <td className="r num nowrap">{short(effDue(r))}</td>
              <td className="lane" aria-label={`Likely done ${short(effP50(r))} to ${short(effP85(r))}, due ${short(effDue(r))}`}>
                <i className={`range ${risk(effSlip(r))}`} style={{ left: x(effP50(r)), right: `calc(100% - ${x(effP85(r))})` }} />
                <i className="due" style={{ left: x(effDue(r)) }} />
              </td>
              <td className="r num risk-cell">
                {a ? <><span className="muted">{pct(r.pSlip)} →</span> <span className={`risk ${risk(a.pSlip)}`}>{pct(a.pSlip)}</span></>
                  : <span className={`risk ${risk(r.pSlip)}`}>{pct(r.pSlip)}</span>}
              </td>
            </tr>);
        })}</tbody>
      </table>
      {f.conflicts.length > 0 && <section className="conflicts">
        <h2>{f.conflicts.length} conflict{f.conflicts.length > 1 ? 's' : ''} a summit would take up</h2>
        <ul>{f.conflicts.map((c) => <li key={c.id}>{c.description}</li>)}</ul>
        <p className="muted">Run a summit from Review to have the team delegates negotiate them.</p>
      </section>}

      <BacktestPanel />
    </div>
  );
}

/** Precomputed by scripts/build-backtest.ts on Apache Kafka's public Jira history. */
function BacktestPanel() {
  const [b, setB] = useState<Backtest | null>(null);
  useEffect(() => {
    let on = true;
    fetch('./backtest.json').then((r) => (r.ok ? r.json() : null)).then((d) => { if (on) setB(d); }, () => {});
    return () => { on = false; };
  }, []);
  if (!b) return null;
  const alarm = b.calibration.filter((x) => x.predicted >= 0.3);
  const alarmN = alarm.reduce((s, x) => s + x.count, 0);
  const alarmHit = Math.round(alarm.reduce((s, x) => s + x.count * x.observed, 0));
  const bins = b.calibration.filter((x) => x.count > 0);
  const low = bins[0];
  return (
    <section className="backtest" aria-label="Backtest">
      <h2>How far should you trust this forecast?</h2>
      <p className="muted">Replayed on Apache Kafka release history: 23 minor releases, 7,359 issues, {b.n} snapshots taken 8, 4 and 2 weeks before each release target.</p>
      <dl className="backtest-stats">
        <div><dt>When risk was ≥ 30%</dt><dd><b className="num">{alarmHit} of {alarmN}</b> slipped</dd></div>
        <div><dt>Hit rate (called slip at ≥ 50%)</dt><dd className="num">{pct(b.hitRate)}</dd></div>
        <div><dt>Brier score (lower is better)</dt><dd className="num">{b.brier.toFixed(3)}</dd></div>
        <div><dt>Base rate (always guessing “slip”)</dt><dd className="num">{pct(b.baseRate)}</dd></div>
      </dl>
      <p className="hint">Hit rate is below the base rate, so treat this as an alarm and a way to compare options — not a promise.{low && low.bin.startsWith('0.0') ? ` The low end is optimistic: ${pct(low.observed)} of the ${low.count} releases scored under 10% still slipped.` : ''}</p>
      <table className="grid backtest-table">
        <thead><tr><th>Predicted slip risk</th><th className="r">Releases</th><th className="r">Actually slipped</th></tr></thead>
        <tbody>{bins.map((x) => <tr key={x.bin}><td>{x.bin}</td><td className="r num">{x.count}</td><td className="r num">{pct(x.observed)}</td></tr>)}</tbody>
      </table>
    </section>
  );
}
