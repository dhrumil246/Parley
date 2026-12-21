// Local design preview only (vite --mode mock): stands in for @forge/bridge with demo data.
const turns = [
  { round: 0, speaker: 'Payments delegate', kind: 'position', content: 'Checkout v2 (PAY-12) ships Jan 12 for the Q1 pricing launch. We are blocked on PLAT-4 rate limiting; without it we slip.', citations: [{ type: 'jira-issue', key: 'PAY-12', url: '#' }, { type: 'jira-issue', key: 'PLAT-4', url: '#' }] },
  { round: 0, speaker: 'Platform delegate', kind: 'position', content: 'PLAT-4 has 14 open issues against our 3 a week. ADR-007 also bars Redis on the checkout path, so the quick cache fix is out.', citations: [{ type: 'decision', key: 'D-7', url: '#' }] },
  { round: 1, speaker: 'Chair', kind: 'proposal', content: 'Move PAY-31 (rate-limit client) to Platform, descope PAY-19 (saved carts) from this release, and push PAY-12 to Jan 26.', citations: [] },
  { round: 1, speaker: 'Platform delegate', kind: 'counter', content: 'We take PAY-31 only if PLAT-9 (eviction audit) moves out. Otherwise our March date breaks.', citations: [{ type: 'jira-issue', key: 'PLAT-9', url: '#' }] },
  { round: 2, speaker: 'Payments delegate', kind: 'accept', content: 'Accepted. Jan 26 still lands before pricing goes live.', citations: [] },
  { round: 2, speaker: 'Parley', kind: 'system', content: '1 unsupported citation removed from Platform delegate.', citations: [] },
];
const fc = (p: number[], e: number) => ({ expectedSlips: e, estimated: false, buckets: ['PAY-12', 'PLAT-4', 'PLAT-2'].map((id, i) => ({ bucketId: id, pSlip: p[i], p50Finish: '2027-01-20', p85Finish: '2027-02-03' })) });
const deal = { id: 'DL-1', status: 'proposed', errors: [], respects: ['D-7'], overrides: [], forecastBefore: fc([0.91, 0.74, 0.2], 1.85), forecastAfter: fc([0.18, 0.31, 0.22], 0.71), operations: [
  { kind: 'reassign', issueKey: 'PAY-31', toTeamId: 'Platform', rationale: 'Platform owns the limiter code path.', evidence: [{ type: 'jira-issue', key: 'PLAT-4', url: '#' }] },
  { kind: 'descope', issueKey: 'PAY-19', rationale: 'Saved carts are not needed for the pricing launch.', evidence: [] },
  { kind: 'changeDueDate', issueKey: 'PAY-12', dueDate: '2027-01-26', rationale: 'Two weeks absorbs the hand-off.', evidence: [] }] };
const decision = { id: 'D-7', title: 'Remove Redis from the checkout path', statement: 'Checkout must not depend on Redis caching.', rationale: 'The March eviction storm took checkout down for 40 minutes (PLAT-9).', decidedBy: 'Priya Natarajan', decidedAt: '2026-03-03', status: 'active', sourceRef: { type: 'confluence-page', key: '77' }, confidence: 0.9, alternativesRejected: ['Bigger Redis cluster', 'Client-side retry only'], affectedKeys: ['PAY-12'], evidence: [{ type: 'confluence-page', key: 'ADR-007', url: '#' }, { type: 'jira-issue', key: 'PLAT-9', url: '#' }] };
const data: Record<string, unknown> = {
  pendingDeals: [{ ...deal, summitId: 'S-1' }],
  listSummits: [{ id: 'S-1', status: 'done', dealStatus: 'proposed', changes: 3, trigger: 'manual', createdAt: new Date(Date.now() - 2 * 60000).toISOString(), agenda: [{ id: 'c1', description: 'PAY-12 Checkout v2 depends on PLAT-4 Rate limiting, which is 91% likely to finish after Jan 12.' }] }, { id: 'S-2', status: 'done', dealStatus: 'approved', changes: 4, trigger: 'scheduled', createdAt: '2026-12-13T02:10:00Z', agenda: [{ id: 'c2', description: 'APP-1 Offline mode waits on PLAT-2 Sync API, 74% likely late.' }] }, { id: 'S-0', status: 'no_conflicts', trigger: 'scheduled', createdAt: '2026-12-10T02:10:00Z', agenda: [] }],
  getSummit: { summit: { id: 'S-1', status: 'done', trigger: 'manual', createdAt: new Date(Date.now() - 2 * 60000).toISOString(), agenda: [{ id: 'c1', description: 'PAY-12 Checkout v2 depends on PLAT-4 Rate limiting, which is 91% likely to finish after Jan 12.' }] }, turns, deal },
  listDecisions: [decision],
  whyForItem: { key: 'PAY-40', graph: { status: 'ok', related: [{ kind: 'BLOCKED_BY', key: 'PLAT-4', summary: 'Rate limiting', url: '#', decisionIds: ['D-7'] }, { kind: 'PARENT', key: 'PAY-12', summary: 'Checkout v2', url: '#', decisionIds: [] }], people: { 'D-7': [{ name: 'Priya Natarajan', role: 'owner' }, { name: 'Sam Lee', role: 'contributor' }] }, decisions: [decision] }, decisions: [], reversals: [{ id: 'R-1', decisionId: 'D-7', explanation: 'PAY-40 adds a Redis cache in front of checkout pricing, which ADR-007 ruled out after the eviction outage.', decision }] },
  getForecast: { forecast: fc([0.91, 0.74, 0.2], 1.85), conflicts: [{ id: 'c1', description: 'PAY-12 depends on PLAT-4, likely late.' }], buckets: [{ id: 'PAY-12', teamId: 'pay', title: 'Checkout v2', targetDate: '2027-01-12', remaining: 6 }, { id: 'PLAT-4', teamId: 'plat', title: 'Rate limiting', targetDate: '2027-01-08', remaining: 14 }, { id: 'PLAT-2', teamId: 'plat', title: 'Audit log', targetDate: '2027-03-01', remaining: 5 }], teams: [{ id: 'pay', name: 'Payments' }, { id: 'plat', name: 'Platform' }], estimated: false },
  getSettings: { isAdmin: true, settings: { enabledProjects: ['PAY', 'PLAT'], enabledSpaces: ['ENG'], commentProjects: ['PAY'], nightlySummit: false, killSwitch: false, dailyTokenCap: 400000, teams: [{ id: 'pay', name: 'Payments', projectKey: 'PAY', capacityPerWeek: 4 }, { id: 'plat', name: 'Platform', projectKey: 'PLAT', capacityPerWeek: 3 }] } },
  budgetStatus: { cap: 400000, remaining: 312400, killSwitch: false },
  listProjects: [{ key: 'PAY', name: 'Payments' }, { key: 'PLAT', name: 'Platform' }, { key: 'APP', name: 'Mobile' }, { key: 'OPS', name: 'Operations' }],
};
export const invoke = async (name: string, payload?: Record<string, any>) => {
  if (name === 'whatIfForecast') {
    // Preview only: a plausible improvement so the sliders move the bars.
    const before = fc([0.91, 0.74, 0.2], 1.85);
    const lift = Math.min(0.9, Math.abs(payload?.dueWeeks ?? 0) / 4 + (payload?.deScope ?? 0) / 10 + (payload?.paceFactor > 1 ? payload.paceFactor - 1 : 0) + (payload?.ignoreBlockers ? 0.4 : 0));
    const p = [Math.max(0.04, 0.91 * (1 - lift)), 0.74, 0.2];
    return { before, after: fc(p, p.reduce((s, x) => s + x, 0)) };
  }
  return data[name] ?? { status: 'applied' };
};
export const realtime = { subscribeGlobal: async () => ({ unsubscribe() {} }) };
export const view = { theme: { enable: async () => {} }, getContext: async () => ({ siteUrl: 'https://example.atlassian.net', moduleKey: new URLSearchParams(location.search).get('m') ?? 'parley-app' }) };
