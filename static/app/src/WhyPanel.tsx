import { useEffect, useState } from 'react';
import { call } from './api';
import { DecisionEntry, type Decision } from './Decisions';
import { ErrorNote } from './ui';

type Reversal = { id: string; decisionId: string; explanation: string; decision: Decision };
type Why = { key?: string; decisions: Decision[]; reversals: Reversal[] };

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
      {w.decisions.map((d) => <DecisionEntry key={d.id} d={d} />)}
      {!w.reversals.length && !w.decisions.length && <p className="muted">No recorded decisions for this item yet. An admin can scan recent history from the Parley page.</p>}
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
      <h3>This may reverse a past decision</h3>
      <p>{r.explanation}</p>
      <DecisionEntry d={r.decision} />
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
