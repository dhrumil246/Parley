import { useEffect, useState } from 'react';
import { call } from './api';
import { Cites, Empty, ErrorNote, type Ref } from './ui';

export type Decision = {
  id: string; title: string; statement: string; rationale: string; decidedBy: string | null; decidedAt: string; status: string;
  sourceRef: Ref; confidence: number; alternativesRejected: string[]; affectedKeys: string[]; evidence: Ref[];
};

const decidedLine = (d: Decision) => {
  const when = /^\d{4}-\d{2}-\d{2}/.test(d.decidedAt ?? '') ? ` ${d.decidedAt.slice(0, 10)}` : '';
  const who = d.decidedBy ? ` by ${d.decidedBy}` : '';
  const status = d.status !== 'active' ? ` Now ${d.status}.` : '';
  return when || who ? `Decided${when}${who}.${status}` : `Date and owner not recorded.${status}`;
};

export function DecisionEntry({ d }: { d: Decision }) {
  return (
    <article className={`decision d-${d.status}`}>
      <h3>{d.title}</h3>
      <p className="statement">{d.statement}</p>
      <p><b>Why:</b> {d.rationale}</p>
      {d.alternativesRejected.length > 0 && <div className="ruled-out"><b>Ruled out</b>
        <ul>{d.alternativesRejected.map((a, i) => <li key={i}>{a}</li>)}</ul></div>}
      <p className="meta">{decidedLine(d)}</p>
      <Cites refs={d.evidence} />
    </article>
  );
}

export function Decisions() {
  const [list, setList] = useState<Decision[] | null>(null);
  const [q, setQ] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [scan, setScan] = useState<{ id: string; phase?: string; processed?: number; found?: number } | null>(null);
  useEffect(() => { call<Decision[]>('listDecisions').then(setList, setError); }, []);
  useEffect(() => {
    if (!scan || scan.phase === 'done') return;
    const t = setInterval(() => call<typeof scan>('scanStatus', { id: scan.id }).then((s) => s && setScan(s)), 3000);
    return () => clearInterval(t);
  }, [scan]);
  const startScan = () => call<{ id: string }>('startHistoryScan').then((r) => setScan({ id: r.id, phase: 'issues' }), setError);

  const shown = (list ?? []).filter((d) => !q || `${d.title} ${d.statement} ${d.affectedKeys.join(' ')}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="decisions">
      <div className="bar">
        <input type="search" placeholder="Filter by words or issue key" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter decisions" />
        <button onClick={startScan} disabled={!!scan && scan.phase !== 'done'}>Scan the last 90 days</button>
      </div>
      {scan && <p className="muted">{scan.phase === 'done' ? `Scan finished: ${scan.found ?? 0} decisions found in ${scan.processed ?? 0} items.` : `Scanning… ${scan.processed ?? 0} items read.`}</p>}
      <ErrorNote error={error} />
      {list && !list.length && <Empty title="No recorded decisions yet">
        <p>Parley records a decision when an issue or page in an enabled project says one was made. Scan recent history to start with what your teams already decided.</p>
      </Empty>}
      {shown.map((d) => <DecisionEntry key={d.id} d={d} />)}
    </div>
  );
}
