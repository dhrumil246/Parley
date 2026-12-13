import { useState } from 'react';
import { call } from './api';
import { opDiff, pct, slipLine, type Op } from './format';
import { Cites, ErrorNote, type Ref } from './ui';

type Forecast = { buckets: { bucketId: string; pSlip: number; p85Finish: string }[]; expectedSlips: number; estimated: boolean };
export type Deal = {
  id: string; status: string; operations: (Op & { evidence: Ref[] })[]; errors: { code: string; message: string }[];
  forecastBefore: Forecast | null; forecastAfter: Forecast | null; respects: string[]; overrides: { decisionId: string; justification: string }[];
};
type Result = { status: string; blocked?: string[]; results?: { op: number; ok: boolean; error?: string }[] };

const MSG: Record<string, string> = {
  applied: 'Approved. The changes are in Jira.', rejected: 'Rejected. Nothing in Jira changed.',
  blocked: 'You need edit access to every issue in this deal:', invalid: 'This deal can no longer be approved.', not_found: 'This deal no longer exists.',
};

export function DealCard({ deal, onChange }: { deal: Deal; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<unknown>(null);
  const open = deal.status === 'proposed' || deal.status === 'contested';
  const act = async (name: 'approveDeal' | 'rejectDeal') => {
    setBusy(true); setError(null);
    try { setResult(await call<Result>(name, { dealId: deal.id })); onChange(); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const b = deal.forecastBefore, a = deal.forecastAfter;
  return (
    <article className={`deal s-${deal.status}`}>
      <header>
        <h3>The deal</h3>
        <span className="badge">{deal.status === 'contested' ? 'Contested: a delegate did not accept' : deal.status}</span>
        {(b?.estimated || a?.estimated) && <span className="badge est" title="Some teams have under four weeks of history, so throughput is estimated from capacity">estimated</span>}
      </header>
      {b && a && <Shift before={b} after={a} />}
      <ul className="diff">
        {deal.operations.map((o, i) => (
          <li key={i}>
            {opDiff(o).map((l, j) => <code key={j} className={l.sign === '-' ? 'del' : 'add'}>{l.sign} {l.text}</code>)}
            <p>{o.rationale} <Cites refs={o.evidence} /></p>
            {result?.results?.[i] && !result.results[i].ok && <p className="error">Not applied: {result.results[i].error}</p>}
          </li>
        ))}
      </ul>
      {deal.overrides.length > 0 && <div className="overrides"><h4>Overrides a past decision</h4>
        {deal.overrides.map((o) => <p key={o.decisionId}><b>{o.decisionId}</b>: {o.justification}</p>)}</div>}
      {deal.errors.length > 0 && <div className="errors" role="alert"><h4>Why this can't be approved</h4>
        <ul>{deal.errors.map((e, i) => <li key={i}>{e.message}</li>)}</ul></div>}
      {result && <p className={`result r-${result.status}`}>{MSG[result.status] ?? result.status} {result.blocked?.join(', ')}</p>}
      <ErrorNote error={error} />
      {open && <footer>
        <button className="primary" disabled={busy || deal.errors.length > 0} onClick={() => act('approveDeal')}>Approve and apply to Jira</button>
        <button disabled={busy} onClick={() => act('rejectDeal')}>Reject</button>
      </footer>}
    </article>
  );
}

function Shift({ before, after }: { before: Forecast; after: Forecast }) {
  const rows = before.buckets.map((x) => ({ id: x.bucketId, b: x.pSlip, a: after.buckets.find((y) => y.bucketId === x.bucketId)?.pSlip ?? x.pSlip }));
  return (
    <div className="shift">
      <p className="slip-line">{slipLine(before.expectedSlips, after.expectedSlips)}</p>
      <table>
        <thead><tr><th>Epic</th><th>Chance of slipping, before and after</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id}><td>{r.id}</td><td>
            <span className="strip"><i className="before" style={{ width: pct(r.b) }} /><i className="after" style={{ width: pct(r.a) }} /></span>
            <span className="num">{pct(r.b)} → {pct(r.a)}</span>
          </td></tr>))}
        </tbody>
      </table>
    </div>
  );
}
