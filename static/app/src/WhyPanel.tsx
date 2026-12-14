import { useEffect, useState } from 'react';
import { call } from './api';
import { DecisionEntry, type Decision, type Person } from './Decisions';
import { IssueKey } from './ui';
import { ErrorNote } from './ui';

type Reversal = { id: string; decisionId: string; explanation: string; decision: Decision };
type Related = { kind: 'PARENT' | 'BLOCKED_BY' | 'BLOCKS' | 'LINKED'; key: string; summary: string; url: string; decisionIds: string[] };
type Graph = { status: 'ok' | 'unavailable'; related: Related[]; people: Record<string, Person[]>; decisions: Decision[] };
type Why = { key?: string; decisions: Decision[]; reversals: Reversal[]; graph?: Graph };
const REL: Record<Related['kind'], string> = { PARENT: 'Parent', BLOCKED_BY: 'Blocked by', BLOCKS: 'Blocks', LINKED: 'Linked' };

export function WhyPanel() {
  const [w, setW] = useState<Why | null>(null);
  const [error, setError] = useState<unknown>(null);
  const load = () => call<Why>('whyForItem').then(setW, setError);
  useEffect(() => { load(); }, []);
  if (error) return <ErrorNote error={error} />;
  if (!w) return <p className="muted">Looking for decisions…</p>;
  return (
    <div className="why">
      {w.reversals.map((r) => <ReversalBanner key={r.id} r={r} onDone={load} />)}
      {w.decisions.length > 0 && <h2 className="why-head">{w.decisions.length === 1 ? 'Decision behind this issue' : `${w.decisions.length} decisions behind this issue`}</h2>}
      {w.decisions.map((d) => <DecisionEntry key={d.id} d={d} compact people={w.graph?.people[d.id]} />)}
      {w.graph && <GraphSection g={w.graph} />}
      {!w.reversals.length && !w.decisions.length && <p className="muted">No recorded decision shapes this issue. Decisions show up here when an issue or page in a watched project records one.</p>}
    </div>
  );
}

function ReversalBanner({ r, onDone }: { r: Reversal; onDone: () => void }) {
  const [mode, setMode] = useState<'idle' | 'override'>('idle');
  const [text, setText] = useState('');
  const [error, setError] = useState<unknown>(null);
  const act = (name: string, extra = {}) => call(name, { reversalId: r.id, ...extra }).then(onDone, setError);
  return (
    <section className="reversal" role="alert">
      <h2><span aria-hidden>!</span> This issue may reverse “{r.decision.title}”</h2>
      <p>{r.explanation}</p>
      <details><summary>The decision</summary><DecisionEntry d={r.decision} compact /></details>
      {mode === 'idle' ? (
        <footer>
          <button className="primary" onClick={() => act('reconsider')}>Reconsider this issue</button>
          <button onClick={() => setMode('override')}>Override with a reason</button>
        </footer>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); act('overrideReversal', { justification: text }); }}>
          <label>What changed since the decision was made?
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="Name the evidence, such as a load test or incident key" /></label>
          <footer>
            <button className="primary" type="submit" disabled={text.trim().length < 20}>Record the override</button>
            <button type="button" onClick={() => setMode('idle')}>Cancel</button>
            {text.trim().length < 20 && <span className="muted">{20 - text.trim().length} more characters</span>}
          </footer>
        </form>
      )}
      <ErrorNote error={error} />
    </section>
  );
}

/** Teamwork Graph: decisions that bind this issue through its parent, blockers and links. */
function GraphSection({ g }: { g: Graph }) {
  if (g.status === 'unavailable') return <p className="hint graph-note">Related work from Teamwork Graph is unavailable right now.</p>;
  if (!g.related.length) return null;
  const withDecisions = g.related.filter((r) => r.decisionIds.length);
  return (
    <section className="graph">
      <h2 className="why-head">Related work {withDecisions.length > 0 && `· ${withDecisions.length} with decisions`}</h2>
      <ul className="related">
        {g.related.map((r) => (
          <li key={r.key}>
            <span className="rel">{REL[r.kind]}</span><IssueKey k={r.key} /><span className="rel-summary">{r.summary}</span>
            {r.decisionIds.map((id) => {
              const d = g.decisions.find((x) => x.id === id);
              return d ? <DecisionEntry key={id} d={d} compact people={g.people[id]} /> : null;
            })}
          </li>
        ))}
      </ul>
      <p className="hint">From Teamwork Graph, showing only what you can open.</p>
    </section>
  );
}
