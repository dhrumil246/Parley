import { useEffect, useState } from 'react';
import { call } from './api';
import { pct } from './format';
import { Dot, Empty, ErrorNote, IssueKey, useTeamColor } from './ui';

type F = {
  forecast: { buckets: { bucketId: string; pSlip: number; p50Finish: string; p85Finish: string }[]; expectedSlips: number };
  conflicts: { id: string; description: string }[];
  buckets: { id: string; teamId: string; title: string; targetDate: string; remaining: number }[];
  teams: { id: string; name: string }[]; estimated: boolean;
};

const t = (d: string) => Date.parse(d);
const short = (d: string) => new Date(d).toLocaleDateString([], { month: 'short', day: 'numeric' });
const risk = (p: number) => (p >= 0.6 ? 'high' : p >= 0.3 ? 'mid' : 'low');

export function Forecast() {
  const [f, setF] = useState<F | null>(null);
  const [team, setTeam] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const color = useTeamColor();
  useEffect(() => { call<F>('getForecast').then(setF, setError); }, []);
  if (error) return <ErrorNote error={error} />;
  if (!f) return <div className="skeleton" aria-label="Simulating"><i /><i /><i /></div>;
  if (!f.buckets.length) return <Empty title="Nothing to forecast"><p>Add teams in Settings and give their epics a due date. Parley then simulates 2,000 futures from each team's real pace.</p></Empty>;

  const name = (id: string) => f.teams.find((x) => x.id === id)?.name ?? id;
  const rows = f.forecast.buckets
    .map((r) => ({ ...r, b: f.buckets.find((x) => x.id === r.bucketId)! }))
    .filter((r) => r.b && (!team || r.b.teamId === team))
    .sort((a, b) => b.pSlip - a.pSlip);
  // One time axis for every row: from today to the latest due date or 85% finish.
  const today = new Date().toISOString().slice(0, 10);
  const lo = t(today);
  const hi = Math.max(...rows.flatMap((r) => [t(r.b.targetDate), t(r.p85Finish)]), lo + 864e5 * 14);
  const x = (d: string) => `${Math.min(100, Math.max(0, ((t(d) - lo) / (hi - lo)) * 100))}%`;
  const late = rows.filter((r) => r.pSlip >= 0.5).length;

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
      <table className="grid timeline">
        <thead><tr>
          <th>Epic</th><th>Team</th><th className="r">Open</th><th className="r">Due</th>
          <th className="axis"><span style={{ left: 0 }}>Today</span><span style={{ left: '50%' }}>{short(new Date((lo + hi) / 2).toISOString())}</span><span style={{ right: 0 }}>{short(new Date(hi).toISOString())}</span></th>
          <th className="r">Slip risk</th>
        </tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.bucketId}>
            <td><IssueKey k={r.b.id} /> <span className="epic-title">{r.b.title}</span></td>
            <td className="nowrap"><Dot color={color(r.b.teamId)} />{name(r.b.teamId)}</td>
            <td className="r num">{r.b.remaining}</td>
            <td className="r num nowrap">{short(r.b.targetDate)}</td>
            <td className="lane" aria-label={`Likely done ${short(r.p50Finish)} to ${short(r.p85Finish)}, due ${short(r.b.targetDate)}`}>
              <i className={`range ${risk(r.pSlip)}`} style={{ left: x(r.p50Finish), right: `calc(100% - ${x(r.p85Finish)})` }} />
              <i className="due" style={{ left: x(r.b.targetDate) }} />
            </td>
            <td className={`r num risk ${risk(r.pSlip)}`}>{pct(r.pSlip)}</td>
          </tr>
        ))}</tbody>
      </table>
      {f.conflicts.length > 0 && <section className="conflicts">
        <h2>{f.conflicts.length} conflict{f.conflicts.length > 1 ? 's' : ''} a summit would take up</h2>
        <ul>{f.conflicts.map((c) => <li key={c.id}>{c.description}</li>)}</ul>
        <p className="muted">Run a summit from Review to have the team delegates negotiate them.</p>
      </section>}
    </div>
  );
}
