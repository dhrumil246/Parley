import { withDeciderNames } from './service';
import { randomUUID } from 'node:crypto';
import { forgeSql, forgeMigrate, type Sql } from '../platform/sql';
import { forgeKv } from '../platform/kvs';
import { forgeLlm } from '../platform/llm';
import { jiraAsApp, jiraAsUser, type JiraClient } from '../platform/jira';
import { confluenceAsApp, confluenceAsUser, type ConfluenceClient } from '../platform/confluence';
import { makeResolver } from '../core/citations';
import { Budget } from '../core/budget';
import { getSettings } from '../db/settings';
import { listDecisions } from '../db/decisions';
import type { Decision } from '../core/types';
import type { PipelineDeps } from './pipeline';
import { makeCanSee } from './service';

let migrated: Promise<unknown> | null = null;
/** Migrations run once per warm runtime; the runner itself skips ones already applied. */
export async function db(): Promise<Sql> {
  migrated ??= forgeMigrate().catch((e) => { migrated = null; throw e; });
  await migrated;
  return forgeSql;
}

export const newId = (prefix: string) => () => `${prefix}-${randomUUID().slice(0, 8)}`;
export const today = () => new Date().toISOString().slice(0, 10);

export interface Site { siteUrl: string; appUrl: string }
/** Resolver calls carry the site and app ids; background functions read the last ones seen. */
export async function rememberSite(ctx: any): Promise<Site> {
  const siteUrl = String(ctx?.siteUrl ?? '').replace(/\/$/, '');
  const m = /extension\/([0-9a-f-]+)\/([0-9a-f-]+)\//.exec(String(ctx?.localId ?? ''));
  const site = { siteUrl, appUrl: m ? `${siteUrl}/jira/apps/${m[1]}/${m[2]}` : `${siteUrl}/jira/apps` };
  if (siteUrl && JSON.stringify(await forgeKv.get('site')) !== JSON.stringify(site)) await forgeKv.set('site', site);
  return site;
}
export const site = async (): Promise<Site> => (await forgeKv.get<Site>('site')) ?? { siteUrl: '', appUrl: '' };

async function citationResolver(sql: Sql, jira: JiraClient, confluence: ConfluenceClient, siteUrl: string) {
  const ids = new Set((await listDecisions(sql)).map((d) => d.id));
  return makeResolver(jira, confluence, ids, siteUrl);
}

/** Background work runs as the app over admin-enabled projects only. */
export async function appDeps(): Promise<PipelineDeps> {
  const sql = await db();
  const settings = await getSettings(forgeKv);
  const { siteUrl, appUrl } = await site();
  return { sql, jira: jiraAsApp, confluence: confluenceAsApp, llm: forgeLlm, budget: new Budget(forgeKv, settings),
    resolver: await citationResolver(sql, jiraAsApp, confluenceAsApp, siteUrl), settings, appUrl, newId: newId('D') };
}

/** Viewer-side: a decision is shown only if the viewer can open where it came from. */
export async function userView(sql: Sql, siteUrl: string) {
  const r = await citationResolver(sql, jiraAsUser(), confluenceAsUser(), siteUrl);
  const canSee = makeCanSee(r);
  const withUrls = (d: Decision): Decision => ({ ...d, evidence: d.evidence.map((e) => ({ ...e, url: r.urlFor(e) })) });
  const userName = async (accountId: string) =>
    ((await jiraAsUser().get<any>(`/rest/api/3/user?accountId=${encodeURIComponent(accountId)}`)) as any)?.displayName ?? null;
  const named = <T extends Decision>(ds: T[]) => withDeciderNames(ds, userName);
  return { canSee, withUrls, resolver: r, named };
}
