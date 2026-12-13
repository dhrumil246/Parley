import type { ReactNode } from 'react';

export type Ref = { type: string; key: string; url?: string; title?: string };
// Pages are known by title; a bare page id means nothing to a reader.
const label = (r: Ref) => r.type === 'confluence-page' ? (r.title ?? 'Confluence page') : r.type === 'decision' ? (r.title ?? `Decision ${r.key}`) : r.key;
export const Cite = ({ r }: { r: Ref }) =>
  r.url ? <a className="cite" href={r.url} target="_blank" rel="noreferrer">{label(r)}</a> : <span className="cite">{label(r)}</span>;
export const Cites = ({ refs }: { refs: Ref[] }) => refs.length ? <span className="cites">{refs.map((r) => <Cite key={r.type + r.key} r={r} />)}</span> : null;

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="empty"><h3>{title}</h3>{children}</div>
);
export const ErrorNote = ({ error }: { error: unknown }) =>
  error ? <p className="error" role="alert">{error instanceof Error ? error.message : String(error)}</p> : null;
