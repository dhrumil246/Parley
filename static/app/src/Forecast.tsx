import { useEffect, useState } from 'react';
import { call } from './api';
import { pct } from './format';
import { Empty, ErrorNote } from './ui';

type F = {
  forecast: { buckets: { bucketId: string; pSlip: number; p50Finish: string; p85Finish: string }[]; expectedSlips: number };
  conflicts: { id: string; description: string }[];
  buckets: { id: string; teamId: string; title: string; targetDate: string; remaining: number }[];
  teams: { id: string; name: string }[]; estimated: boolean;
};

export function Forecast() {
  const [f, setF] = useState<F | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => { call<F>('getForecast').then(setF, setError); }, []);
  if (error) return <ErrorNote error={error} />;
  if (!f) return <p className="muted">Simulating 2,000 possible futures…</p>;
  if (!f.buckets.length) return <Empty title="Nothing to forecast"><p>Add teams in Settings, and give their epics a due date.</p></Empty>;
  const team = (id: string) => f.teams.find((t) => t.id === id)?.name ?? id;
  const rows = [...f.forecast.buckets].sort((a, b) => b.pSlip - a.pSlip);
  return (
    <div className="forecast">
      <p className="lede">About <b>{f.forecast.expectedSlips.toFixed(1)}</b> of {f.buckets.length} epics are expected to miss their date.
        {f.estimated && ' Some teams have little history, so their pace is estimated from capacity.'}</p>
      <table>
        <thead><tr><th>Epic</th><th>Team</th><th>Due</th><th>Likely done (50% / 85%)</th><th>Chance of slipping</th></tr></thead>
        <tbody>{rows.map((r) => {
          const b = f.buckets.find((x) => x.id === r.bucketId)!;
          return (
            <tr key={r.bucketId}>
              <td><b>{b.id}</b> {b.title}</td><td>{team(b.teamId)}</td><td>{b.targetDate}</td><td>{r.p50Finish} / {r.p85Finish}</td>
              <td><span className="strip"><i className="after" style={{ width: pct(r.pSlip) }} /></span><span className="num">{pct(r.pSlip)}</span></td>
            </tr>);
        })}</tbody>
      </table>
      {f.conflicts.length > 0 && <div className="agenda"><h3>Conflicts a summit would take up</h3>
        <ul>{f.conflicts.map((c) => <li key={c.id}>{c.description}</li>)}</ul></div>}
    </div>
  );
}
