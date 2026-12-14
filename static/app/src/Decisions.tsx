import { useEffect, useState } from 'react';
import { call } from './api';
import { Cite, Cites, Empty, ErrorNote, IssueKey, Pill, type Ref } from './ui';

export type Decision = {
  id: string; title: string; statement: string; rationale: string; decidedBy: string | null; decidedAt: string; status: string;
  sourceRef: Ref; confidence: number; alternativesRejected: string[]; affectedKeys: string[]; evidence: Ref[];
};

const date = (d: Decision) => (/^\d{4}-\d{2}-\d{2}/.test(d.decidedAt ?? '') ? d.decidedAt.slice(0, 10) : null);
const STATUS: Record<string, [string, 'success' | 'neutral' | 'attention']> = {
  active: ['Active', 'success'], superseded: ['Superseded', 'neutral'], reversed: ['Reversed', 'attention'],
};

/** The full record: what, why, what was ruled out, who and when, where it came from. */
export type Person = { name: string; role: 'owner' | 'contributor' };
export function DecisionEntry({ d, compact = false, people }: { d: Decision; compact?: boolean; people?: Person[] }) {
  const [label, tone] = STATUS[d.status] ?? [d.status, 'neutral'];
  return (
    <article className={`decision ${compact ? 'compact' : ''}`}>
      <header>
        {compact ? <h3>{d.title}</h3> : <h1>{d.title}</h1>}
        <p className="meta"><Pill tone={tone}>{label}</Pill>
          <span>{[date(d) ? `Decided ${date(d)}` : 'Date not recorded', d.decidedBy && `by ${d.decidedBy}`].filter(Boolean).join(' ')}</span></p>
      </header>
      <p className="statement">{d.statement}</p>
      <dl className="facts">
        <dt>Why</dt><dd>{d.rationale}</dd>
        {d.alternativesRejected.length > 0 && <><dt>Ruled out</dt><dd><ul>{d.alternativesRejected.map((a, i) => <li key={i}>{a}</li>)}</ul></dd></>}
        {d.affectedKeys.length > 0 && <><dt>Affects</dt><dd className="keys">{d.affectedKeys.map((k) => <IssueKey key={k} k={k} />)}</dd></>}
        <dt>Source</dt><dd>{d.sourceRef.type === 'decision' ? 'A summit deal approved in Parley' : <Cite r={d.sourceRef} />}</dd>
        {people && people.length > 0 && <><dt>People</dt><dd>{people.map((p) => `${p.name}${p.role === 'owner' ? ' (owner)' : ''}`).join(', ')}</dd></>}
        {d.evidence.length > 0 && <><dt>Evidence</dt><dd><Cites refs={d.evidence} /></dd></>}
      </dl>
    </article>
  );
}

export function Decisions() {
  const [list, setList] = useState<Decision[] | null>(null);
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [scan, setScan] = useState<{ id: string; phase?: string; processed?: number; found?: number } | null>(null);
  const load = () => call<Decision[]>('listDecisions').then(setList, setError);
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!scan) return;
    if (scan.phase === 'done') { load(); return; }
    const t = setInterval(() => call<typeof scan>('scanStatus', { id: scan.id }).then((s) => s && setScan(s)), 3000);
    return () => clearInterval(t);
  }, [scan?.phase, scan?.id]);
  const startScan = () => { setError(null); call<{ id: string }>('startHistoryScan').then((r) => setScan({ id: r.id, phase: 'issues' }), setError); };

  const words = q.trim().toLowerCase();
  const shown = (list ?? [])
    .filter((d) => all || d.status === 'active')
    .filter((d) => !words || `${d.title} ${d.statement} ${d.rationale} ${d.affectedKeys.join(' ')}`.toLowerCase().includes(words))
    .sort((a, b) => (b.decidedAt ?? '').localeCompare(a.decidedAt ?? ''));
  const current = shown.find((d) => d.id === sel) ?? shown[0];
  const scanning = !!scan && scan.phase !== 'done';

  return (
    <div className="split">
      <aside className="list-pane" aria-label="Decisions">
        <div className="pane-head">
          <h2>Decisions <span className="count">{shown.length}</span></h2>
          <button onClick={startScan} disabled={scanning} title="Admins only. Reads the last 90 days of enabled projects and spaces.">
            {scanning ? `Scanning… ${scan?.processed ?? 0}` : 'Scan history'}</button>
        </div>
        <div className="filters">
          <input type="search" placeholder="Search text or issue key" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search decisions" />
          <div className="seg" role="group" aria-label="Status">
            <button aria-pressed={!all} onClick={() => setAll(false)}>Active</button>
            <button aria-pressed={all} onClick={() => setAll(true)}>All</button>
          </div>
        </div>
        {scan?.phase === 'done' && <p className="muted pad">Scan finished: {scan.found ?? 0} new decisions in {scan.processed ?? 0} items.</p>}
        <ErrorNote error={error} />
        <ul className="rows">
          {shown.map((d) => (
            <li key={d.id}>
              <button className={`row ${current?.id === d.id ? 'on' : ''}`} onClick={() => setSel(d.id)} aria-current={current?.id === d.id}>
                <span className="row-title">{d.title}</span>
                <span className="row-meta">{d.status !== 'active' && <Pill tone="neutral">{STATUS[d.status]?.[0] ?? d.status}</Pill>}
                  <span>{date(d) ?? 'undated'}</span><span>{d.sourceRef.type === 'confluence-page' ? 'Page' : 'Issue'}</span>
                  {d.affectedKeys.length > 0 && <span>{d.affectedKeys.length} issue{d.affectedKeys.length > 1 ? 's' : ''}</span>}</span>
              </button>
            </li>
          ))}
        </ul>
        {list && list.length > 0 && !shown.length && <p className="muted pad">No decisions match. {!all && 'Try All to include superseded ones.'}</p>}
      </aside>
      <section className="detail-pane">
        {list && !list.length && <Empty title="No decisions recorded yet">
          <p>Parley records a decision when an issue or Confluence page in a watched project says one was made. Scan history to pick up what your teams already decided.</p>
        </Empty>}
        {!list && !error && <div className="skeleton" aria-label="Loading decisions"><i /><i /><i /></div>}
        {current && <DecisionEntry d={current} />}
      </section>
    </div>
  );
}
