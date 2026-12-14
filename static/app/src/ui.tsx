import { createContext, useContext, type ReactNode } from 'react';
import { uniqueRefs } from './format';

export type Ref = { type: string; key: string; url?: string; title?: string };
export type Team = { id: string; name: string; projectKey: string; capacityPerWeek: number };

/** Site URL and teams, loaded once by the app shell. */
export const Ctx = createContext<{ siteUrl: string; teams: Team[] }>({ siteUrl: '', teams: [] });
export const useCtx = () => useContext(Ctx);

const issueUrl = (siteUrl: string, key: string) => (siteUrl ? `${siteUrl}/browse/${key}` : undefined);

/** An issue key that opens the issue in a new tab. */
export function IssueKey({ k }: { k: string }) {
  const url = issueUrl(useCtx().siteUrl, k);
  return url ? <a className="key" href={url} target="_blank" rel="noreferrer">{k}</a> : <span className="key">{k}</span>;
}

// Pages are known by title; a bare page id means nothing to a reader.
const label = (r: Ref) => r.type === 'confluence-page' ? (r.title ?? 'Confluence page') : r.type === 'decision' ? (r.title ?? 'A recorded decision') : r.key;
const KIND: Record<string, string> = { 'jira-issue': 'Issue', 'confluence-page': 'Page', decision: 'Decision' };
export const Cite = ({ r }: { r: Ref }) => {
  const url = r.url ?? (r.type === 'jira-issue' ? issueUrl(useCtx().siteUrl, r.key) : undefined);
  const body = <><span className="cite-kind">{KIND[r.type] ?? r.type}</span>{label(r)}</>;
  return url ? <a className="cite" href={url} target="_blank" rel="noreferrer">{body}</a> : <span className="cite">{body}</span>;
};
export const Cites = ({ refs }: { refs: Ref[] }) => refs.length ? <span className="cites">{uniqueRefs(refs).map((r) => <Cite key={r.type + r.key} r={r} />)}</span> : null;

export type Tone = 'neutral' | 'info' | 'attention' | 'success' | 'danger';
export const Pill = ({ tone, children }: { tone: Tone; children: ReactNode }) => <span className={`pill t-${tone}`}>{children}</span>;

const DOTS = ['#2898bd', '#8f7ee7', '#e56910', '#943d73', '#1f845a', '#c9372c', '#5e4db2', '#a54800'];
/** Stable colour per team, matched by id, project key or "<Name> delegate". */
export function useTeamColor() {
  const { teams } = useCtx();
  return (who: string) => {
    const i = teams.findIndex((t) => t.id === who || t.projectKey === who || who.startsWith(t.name));
    return i < 0 ? null : `var(--ds-chart-categorical-${(i % 8) + 1}, ${DOTS[i % 8]})`;
  };
}
export const Dot = ({ color }: { color: string | null }) => <i className="dot" style={color ? { background: color } : undefined} aria-hidden />;

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="empty"><h3>{title}</h3>{children}</div>
);
export const ErrorNote = ({ error }: { error: unknown }) =>
  error ? <p className="error" role="alert">{error instanceof Error ? error.message : String(error)}</p> : null;

export const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  if (m < 24 * 60) return `${Math.round(m / 60)}h ago`;
  return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' });
};
