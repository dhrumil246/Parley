import type { Settings } from '../core/types';
import { prefilter, type ChangeEvent } from '../core/decisions/prefilter';
import { adfToText } from '../core/decisions/reconstruct';

const text = (body: unknown) => (typeof body === 'string' ? body : adfToText(body));

/** Jira product event → ChangeEvent. Versions are stable per change so duplicate deliveries dedupe. */
export function jiraEventToChange(e: any): (ChangeEvent & { created: boolean }) | null {
  const issue = e?.issue;
  if (!issue?.key) return null;
  const created = e.eventType === 'avi:jira:created:issue';
  const base = {
    source: { type: 'jira-issue' as const, key: issue.key }, projectOrSpace: issue.fields?.project?.key ?? issue.key.split('-')[0],
    title: issue.fields?.summary ?? issue.key,
    changedFields: (e.changelog?.items ?? []).map((i: any) => ({ field: String(i.field), from: i.fromString ?? null, to: i.toString ?? null })),
    created,
  };
  if (e.comment) return { ...base, version: `cm:${e.comment.id}`, newComment: text(e.comment.body) };
  if (created) return { ...base, version: 'created', bodyText: text(issue.fields?.description) };
  return { ...base, version: e.changelog?.id ? `cl:${e.changelog.id}` : `ts:${e.timestamp ?? Date.now()}` };
}

/** Background work runs only for opted-in projects; new issues always get a reversal check, other changes must look like decisions. */
export function shouldEnqueue(c: ChangeEvent & { created?: boolean }, s: Settings): boolean {
  if (s.killSwitch || !s.enabledProjects.includes(c.projectOrSpace)) return false;
  return Boolean(c.created) || prefilter(c);
}

const KEY = /^[A-Z][A-Z0-9_]{0,19}$/;
const keys = (xs: string[]) => xs.map((x) => {
  const k = String(x).trim().toUpperCase();
  if (!KEY.test(k)) throw new Error(`Invalid project key: ${String(x).slice(0, 30)}`);
  return k;
});

export function cleanSettings(s: Settings): Settings {
  for (const t of s.teams) if (!(Number(t.capacityPerWeek) > 0)) throw new Error(`Team ${t.name} needs a capacity above 0.`);
  return {
    enabledProjects: keys(s.enabledProjects), enabledSpaces: s.enabledSpaces.map((x) => String(x).trim()).filter(Boolean),
    commentProjects: keys(s.commentProjects), nightlySummit: Boolean(s.nightlySummit), killSwitch: Boolean(s.killSwitch),
    dailyTokenCap: Math.min(2_000_000, Math.max(10_000, Math.round(Number(s.dailyTokenCap) || 0))),
    teams: s.teams.map((t) => ({ id: String(t.id).trim().toLowerCase().replace(/[^a-z0-9-]/g, '-') || keys([t.projectKey])[0].toLowerCase(),
      name: String(t.name).trim().slice(0, 60), projectKey: keys([t.projectKey])[0], capacityPerWeek: Number(t.capacityPerWeek) })),
  };
}

export function isAdminResponse(r: any): boolean { return r?.permissions?.ADMINISTER?.havePermission === true; }

/** Confluence page product event → ChangeEvent; the page version number keeps duplicate deliveries idempotent. */
export function pageEventToChange(e: any): ChangeEvent | null {
  const c = e?.content;
  if (!c?.id || !c.space?.key) return null;
  return { source: { type: 'confluence-page', key: String(c.id) }, version: `v${c.version?.number ?? 0}`, projectOrSpace: c.space.key,
    title: c.title ?? String(c.id), changedFields: [] };
}
