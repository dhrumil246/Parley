/** The demo world, described as data. `runSeed` turns it into Jira and Confluence content and is safe to run twice. */
import type { Settings } from '../src/core/types';

export interface SeedIssue {
  ref: string; project: string; type: 'Epic' | 'Task'; summary: string; description: string;
  parent?: string; dueWeeks?: number; labels: string[]; done?: boolean; comment?: string;
}
export interface SeedPlan {
  today: string;
  projects: { key: string; name: string }[];
  space: { key: string; name: string };
  issues: SeedIssue[];
  links: { blocker: string; blocked: string }[];
  /** `{{ref}}` in a page body or comment becomes that issue's real key. */
  pages: { title: string; body: string }[];
  settings: Settings;
}

const SEED = 'parley-seed';
const kids = (project: string, parent: string, items: [string, string][]): SeedIssue[] =>
  items.map(([summary, description], i) => ({ ref: `${parent}-${i + 1}`, project, type: 'Task', summary, description, parent, labels: [SEED] }));

export function seedPlan(today: string): SeedPlan {
  const issues: SeedIssue[] = [
    // Payments: the launch everyone cares about, blocked on Platform.
    { ref: 'pay-checkout', project: 'PAY', type: 'Epic', summary: 'Checkout v2', dueWeeks: 4, labels: [SEED],
      description: 'New checkout for the Q1 pricing launch. Needs price quotes from Payments API v3.' },
    ...kids('PAY', 'pay-checkout', [
      ['Price quote latency under 200 ms', 'Quotes are slow under load. Caching options still to be evaluated.'],
      ['Checkout v2 payment form', 'New card form with saved methods.'],
      ['Order summary on API v3 quotes', 'Switch the summary to Payments API v3 quote objects.'],
      ['Saved carts', 'Let signed-in shoppers keep a cart for 30 days. Nice to have for launch.'],
      ['Checkout v2 feature flag and rollout', 'Ramp 5%, 25%, 100% behind a flag.'],
      ['Checkout v2 load test', 'Prove 2x Black Friday peak before launch.'],
    ]),
    { ref: 'pay-refunds', project: 'PAY', type: 'Epic', summary: 'Refund automation', dueWeeks: 6, labels: [SEED],
      description: 'Self-serve refunds under $200 without an agent.' },
    ...kids('PAY', 'pay-refunds', [
      ['Refund eligibility rules', 'Rules engine for the $200 threshold.'],
      ['Refund request page', 'Customer-facing request form.'],
      ['Refund ledger entries', 'Post refunds to the ledger with an audit trail.'],
      ['Refund notifications', 'Email and push on approval.'],
    ]),

    // Platform: overloaded, and owner of the API everyone waits on.
    { ref: 'plat-api', project: 'CORE', type: 'Epic', summary: 'Payments API v3', dueWeeks: 3, labels: [SEED],
      description: 'Versioned payments API with price quotes. Checkout v2 and Offline cart both depend on it.' },
    ...kids('CORE', 'plat-api', [
      ['Quote endpoint p99 under 50 ms', 'Required by ADR-007: checkout calls quotes directly with no shared cache.'],
      ['API v3 auth scopes', 'Per-client scopes for quote and charge.'],
      ['Rate limiting for API v3', 'Token bucket per client.'],
      ['Idempotency keys on charge', 'Safe retries for charge requests.'],
      ['API v3 schema and docs', 'Publish the OpenAPI schema.'],
      ['Migrate quote storage to Postgres read replicas', 'Replaces the old Redis-backed quote store.'],
      ['API v3 contract tests', 'Consumer contract tests for Checkout and Mobile.'],
      ['API v3 canary deploy', 'Canary with automatic rollback.'],
    ]),
    { ref: 'plat-obs', project: 'CORE', type: 'Epic', summary: 'Observability baseline', dueWeeks: 6, labels: [SEED],
      description: 'SLOs and alerting for every tier-1 service.' },
    ...kids('CORE', 'plat-obs', [
      ['Checkout SLO dashboard', 'p99 latency and error budget.'],
      ['Alert routing to on-call', 'Route by service owner.'],
      ['Trace sampling for payments', 'Tail-based sampling.'],
      ['Runbook links on alerts', 'Every alert links its runbook.'],
    ]),
    { ref: 'inc', project: 'CORE', type: 'Task', summary: 'INCIDENT: checkout latency spike caused by Redis eviction storm', labels: [SEED, 'incident'], done: true,
      description: 'On 3 March 2026 a Redis eviction storm pushed checkout p99 latency to 9 s for 40 minutes. Root cause: the price cache shared a Redis cluster with sessions; memory pressure evicted hot keys and every request fell through to the pricing service at once.' },
    { ref: 'plat-redis', project: 'CORE', type: 'Task', summary: 'Remove Redis from checkout cart service', labels: [SEED], done: true,
      description: 'Follow-up to the eviction storm incident.', comment: 'We decided to remove Redis from checkout; see ADR-007' },

    // Mobile: calmer, but also waiting on API v3.
    { ref: 'mob-offline', project: 'APP', type: 'Epic', summary: 'Offline cart', dueWeeks: 5, labels: [SEED],
      description: 'Keep the cart usable without a connection and sync quotes when back online.' },
    ...kids('APP', 'mob-offline', [
      ['Local cart store', 'Persist the cart on device.'],
      ['Quote refresh on reconnect', 'Call API v3 quotes after reconnecting.'],
      ['Offline banner', 'Tell shoppers prices may change.'],
      ['Conflict resolution for synced carts', 'Last write wins, with a notice.'],
      ['Offline cart analytics', 'Track offline sessions.'],
    ]),
    { ref: 'mob-release', project: 'APP', type: 'Epic', summary: 'App store release 4.2', dueWeeks: 3, labels: [SEED],
      description: 'Quarterly release.' },
    ...kids('APP', 'mob-release', [
      ['Release notes 4.2', 'Store copy.'],
      ['Crash fixes from 4.1', 'Top five crashes.'],
      ['Accessibility pass', 'Dynamic type and VoiceOver labels.'],
      ['Store screenshots', 'Refresh for the new checkout.'],
    ]),
  ];

  const adr = [
    '<p><strong>Status:</strong> Accepted. Decided 3 March 2026 by Priya Natarajan (Platform) with Payments.</p>',
    '<h2>Context</h2>',
    '<p>Incident {{inc}}: a Redis eviction storm pushed checkout p99 latency to 9 s for 40 minutes. The price cache shared a Redis cluster with sessions, so memory pressure evicted hot keys and all traffic hit pricing at once.</p>',
    '<h2>Decision</h2>',
    '<p>We decided to remove Redis from the checkout path. Checkout requests price quotes from the Payments API directly and may keep an in-process cache of at most 30 seconds. No shared cache sits between checkout and pricing.</p>',
    '<h2>Alternatives rejected</h2>',
    '<ul><li>A larger Redis cluster: moves the failure point instead of removing it.</li><li>Client-side retries only: amplify load during an eviction storm.</li></ul>',
    '<h2>Consequences</h2>',
    '<p>The quote endpoint must hold p99 under 50 ms ({{plat-api-1}}). Cart service work to remove Redis: {{plat-redis}}.</p>',
  ].join('');

  return {
    today,
    projects: [{ key: 'PAY', name: 'Payments' }, { key: 'CORE', name: 'Platform' }, { key: 'APP', name: 'Mobile' }],
    space: { key: 'ENG', name: 'Engineering' },
    issues,
    links: [{ blocker: 'plat-api', blocked: 'pay-checkout' }, { blocker: 'plat-api', blocked: 'mob-offline' }],
    pages: [{ title: 'ADR-007: Remove Redis from checkout path', body: adr }],
    settings: {
      enabledProjects: ['PAY', 'CORE', 'APP'], enabledSpaces: ['ENG'], commentProjects: ['PAY'],
      nightlySummit: false, killSwitch: false, dailyTokenCap: 400_000,
      teams: [
        { id: 'pay', name: 'Payments', projectKey: 'PAY', capacityPerWeek: 3 },
        { id: 'plat', name: 'Platform', projectKey: 'CORE', capacityPerWeek: 2 },
        { id: 'mob', name: 'Mobile', projectKey: 'APP', capacityPerWeek: 3 },
      ],
    },
  };
}

/** Everything runSeed needs from Jira and Confluence. Seed issues are matched by summary among `parley-seed` issues. */
export interface SeedApi {
  myself(): Promise<string>;
  projectExists(key: string): Promise<boolean>;
  /** True when the project holds any issue without the parley-seed label. */
  hasForeignIssues(key: string): Promise<boolean>;
  createProject(p: { key: string; name: string; leadAccountId: string }): Promise<void>;
  seedIssues(project: string): Promise<Map<string, string>>;
  createIssue(i: { project: string; type: string; summary: string; description: string; parentKey?: string; dueDate?: string; labels: string[] }): Promise<string>;
  linkExists(blockerKey: string, blockedKey: string): Promise<boolean>;
  link(blockerKey: string, blockedKey: string): Promise<void>;
  markDone(key: string): Promise<void>;
  hasComment(key: string, text: string): Promise<boolean>;
  comment(key: string, text: string): Promise<void>;
  spaceId(key: string): Promise<string | null>;
  createSpace(s: { key: string; name: string }): Promise<string>;
  pageExists(spaceId: string, title: string): Promise<boolean>;
  createPage(spaceId: string, title: string, storageBody: string): Promise<void>;
}

const addDays = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);

export async function runSeed(plan: SeedPlan, api: SeedApi, log: (m: string) => void = console.log): Promise<Map<string, string>> {
  const lead = await api.myself();
  // Never mix the demo into real work: check every project before writing anything.
  for (const p of plan.projects) {
    if ((await api.projectExists(p.key)) && (await api.hasForeignIssues(p.key)))
      throw new Error(`Project ${p.key} already exists with issues Parley did not create. Rename or remove it, or change the key in scripts/seedPlan.ts.`);
  }
  for (const p of plan.projects) {
    if (await api.projectExists(p.key)) log(`project ${p.key} exists`);
    else { await api.createProject({ ...p, leadAccountId: lead }); log(`created project ${p.key}`); }
  }

  const keys = new Map<string, string>();
  const existing = new Map<string, Map<string, string>>();
  for (const p of plan.projects) existing.set(p.key, await api.seedIssues(p.key));
  // Epics first so children can name their parent.
  for (const i of [...plan.issues].sort((a, b) => Number(b.type === 'Epic') - Number(a.type === 'Epic'))) {
    const found = existing.get(i.project)?.get(i.summary);
    if (found) { keys.set(i.ref, found); continue; }
    const key = await api.createIssue({ project: i.project, type: i.type, summary: i.summary, description: i.description, labels: i.labels,
      parentKey: i.parent ? keys.get(i.parent) : undefined, dueDate: i.dueWeeks ? addDays(plan.today, i.dueWeeks * 7) : undefined });
    keys.set(i.ref, key);
    log(`created ${key} ${i.summary}`);
  }

  const fill = (s: string) => s.replace(/\{\{([a-z0-9-]+)\}\}/g, (_, ref) => {
    const k = keys.get(ref);
    if (!k) throw new Error(`Seed placeholder {{${ref}}} names no issue`);
    return k;
  });

  for (const l of plan.links) {
    const [a, b] = [keys.get(l.blocker)!, keys.get(l.blocked)!];
    if (!(await api.linkExists(a, b))) { await api.link(a, b); log(`${a} blocks ${b}`); }
  }
  for (const i of plan.issues) {
    const key = keys.get(i.ref)!;
    if (i.done) await api.markDone(key);
    if (i.comment && !(await api.hasComment(key, fill(i.comment)))) { await api.comment(key, fill(i.comment)); log(`commented on ${key}`); }
  }

  const sid = (await api.spaceId(plan.space.key)) ?? (await api.createSpace(plan.space));
  for (const p of plan.pages) {
    if (await api.pageExists(sid, p.title)) log(`page "${p.title}" exists`);
    else { await api.createPage(sid, p.title, fill(p.body)); log(`created page "${p.title}"`); }
  }
  return keys;
}
