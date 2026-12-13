/**
 * Seeds the Parley demo on your own Atlassian site. Run: npm run seed
 * Reads ATLASSIAN_EMAIL, ATLASSIAN_API_TOKEN and SITE_URL from .env (never committed). Safe to run again.
 */
import { existsSync } from 'node:fs';
import { seedPlan, runSeed, type SeedApi } from './seedPlan';

if (existsSync('.env')) process.loadEnvFile('.env');
const { ATLASSIAN_EMAIL: email, ATLASSIAN_API_TOKEN: token, SITE_URL: rawSite } = process.env;
if (!email || !token || !rawSite) {
  console.error('Set ATLASSIAN_EMAIL, ATLASSIAN_API_TOKEN and SITE_URL in .env (see .env.example).');
  process.exit(1);
}
const site = rawSite.replace(/\/$/, '');
if (/your-site|example\.com/.test(site + email)) { console.error('.env still has the placeholder from .env.example: set SITE_URL and ATLASSIAN_EMAIL to your own.'); process.exit(1); }
if (!/^https:\/\/[a-z0-9-]+\.atlassian\.net$/.test(site)) { console.error(`SITE_URL must look like https://your-site.atlassian.net, got ${site}`); process.exit(1); }

const auth = `Basic ${Buffer.from(`${email}:${token}`).toString('base64')}`;
class HttpError extends Error { constructor(public status: number, m: string) { super(m); } }
async function req<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(site + path, { method, headers: { Authorization: auth, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body) });
  if (!res.ok) {
    // On 401 Atlassian names the reason in headers (e.g. a managed account whose org blocks API tokens).
    const why = res.status === 401 ? ['x-failure-category', 'x-seraph-loginreason', 'www-authenticate', 'x-aaccountid']
      .map((h) => res.headers.get(h) && `${h}: ${res.headers.get(h)}`).filter(Boolean).join('; ') : '';
    throw new HttpError(res.status, `${method} ${path} → ${res.status}: ${(await res.text()).slice(0, 400)}${why ? `\n  ${why}` : ''}`);
  }
  return (res.status === 204 ? undefined : res.json().catch(() => undefined)) as T;
}
const exists = (p: Promise<unknown>) => p.then(() => true, (e) => { if (e instanceof HttpError && e.status === 404) return false; throw e; });
const adf = (text: string) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
const enc = encodeURIComponent;

const blockedBy = async (blocked: string) =>
  ((await req('GET', `/rest/api/3/issue/${enc(blocked)}?fields=issuelinks`)).fields.issuelinks ?? []).filter((l: any) => l.type?.name === 'Blocks');

const api: SeedApi = {
  async myself() { return (await req('GET', '/rest/api/3/myself')).accountId; },
  projectExists: (key) => exists(req('GET', `/rest/api/3/project/${enc(key)}`)),
  async hasForeignIssues(key) {
    const r = await req('POST', '/rest/api/3/search/jql', { jql: `project = "${key}" AND (labels IS EMPTY OR labels != parley-seed)`, fields: ['summary'], maxResults: 1 });
    return (r.issues ?? []).length > 0;
  },
  async createProject(p) {
    await req('POST', '/rest/api/3/project', { key: p.key, name: p.name, leadAccountId: p.leadAccountId, assigneeType: 'UNASSIGNED',
      projectTypeKey: 'software', projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-scrum-classic' });
  },
  async seedIssues(project) {
    const r = await req('POST', '/rest/api/3/search/jql', { jql: `project = "${project}" AND labels = parley-seed`, fields: ['summary'], maxResults: 100 });
    return new Map((r.issues ?? []).map((i: any) => [i.fields.summary, i.key]));
  },
  async createIssue(i) {
    const fields: Record<string, unknown> = { project: { key: i.project }, issuetype: { name: i.type }, summary: i.summary,
      description: adf(i.description), labels: i.labels };
    if (i.parentKey) fields.parent = { key: i.parentKey };
    if (i.dueDate) fields.duedate = i.dueDate;
    return (await req('POST', '/rest/api/3/issue', { fields })).key;
  },
  // Viewed from the blocked issue, its blocker appears as `inwardIssue` ("is blocked by"), the same reading Parley's loader uses.
  linkExists: async (blocker, blocked) => (await blockedBy(blocked)).some((l: any) => l.inwardIssue?.key === blocker),
  async link(blocker, blocked) {
    await req('POST', '/rest/api/3/issueLink', { type: { name: 'Blocks' }, inwardIssue: { key: blocker }, outwardIssue: { key: blocked } });
    if (await api.linkExists(blocker, blocked)) return;
    // Direction came out reversed on this site: remove it and swap.
    const wrong = (await blockedBy(blocked)).find((l: any) => l.outwardIssue?.key === blocker);
    if (wrong) await req('DELETE', `/rest/api/3/issueLink/${wrong.id}`);
    await req('POST', '/rest/api/3/issueLink', { type: { name: 'Blocks' }, inwardIssue: { key: blocked }, outwardIssue: { key: blocker } });
    if (!(await api.linkExists(blocker, blocked))) throw new Error(`Could not make ${blocker} block ${blocked}`);
  },
  async markDone(key) {
    const st = (await req('GET', `/rest/api/3/issue/${enc(key)}?fields=status`)).fields.status;
    if (st?.statusCategory?.key === 'done') return;
    const t = (await req('GET', `/rest/api/3/issue/${enc(key)}/transitions`)).transitions.find((x: any) => x.to?.statusCategory?.key === 'done');
    if (!t) throw new Error(`No transition to Done for ${key}`);
    await req('POST', `/rest/api/3/issue/${enc(key)}/transitions`, { transition: { id: t.id } });
  },
  hasComment: async (key, text) => JSON.stringify((await req('GET', `/rest/api/3/issue/${enc(key)}/comment`)).comments ?? []).includes(text),
  async comment(key, text) { await req('POST', `/rest/api/3/issue/${enc(key)}/comment`, { body: adf(text) }); },
  async spaceId(key) { return (await req('GET', `/wiki/api/v2/spaces?keys=${enc(key)}`)).results?.[0]?.id ?? null; },
  async createSpace(s) { return String((await req('POST', '/wiki/rest/api/space', { key: s.key, name: s.name })).id); },
  pageExists: async (sid, title) => ((await req('GET', `/wiki/api/v2/pages?space-id=${enc(sid)}&title=${enc(title)}`)).results ?? []).length > 0,
  async createPage(sid, title, value) {
    await req('POST', '/wiki/api/v2/pages', { spaceId: sid, status: 'current', title, body: { representation: 'storage', value } });
  },
};

const plan = seedPlan(new Date().toISOString().slice(0, 10));
runSeed(plan, api).then(() => {
  console.log(`\nSeeded ${site}.
Next, in Jira: Apps → Parley → Settings, click "Use the demo teams", then Save settings.
Then on the Decisions tab, click "Scan the last 90 days" to record ADR-007.`);
}, (e) => { console.error(`\nSeed stopped: ${e.message}`); process.exit(1); });
