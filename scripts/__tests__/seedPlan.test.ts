import { describe, it, expect } from 'vitest';
import { seedPlan, runSeed, type SeedApi } from '../seedPlan';

const plan = seedPlan('2026-12-14');
const byRef = (r: string) => plan.issues.find((i) => i.ref === r)!;

describe('seedPlan', () => {
  it('has Platform (CORE) "Payments API v3" blocking PAY "Checkout v2"', () => {
    const l = plan.links.find((x) => byRef(x.blocked).summary === 'Checkout v2')!;
    expect(byRef(l.blocker)).toMatchObject({ project: 'CORE', type: 'Epic', summary: 'Payments API v3' });
    expect(byRef(l.blocked)).toMatchObject({ project: 'PAY', type: 'Epic' });
  });
  it('overloads the Platform epic so it forecasts late', () => {
    const epic = plan.issues.find((i) => i.summary === 'Payments API v3')!;
    const kids = plan.issues.filter((i) => i.parent === epic.ref).length;
    const cap = plan.settings.teams.find((t) => t.projectKey === 'CORE')!.capacityPerWeek;
    expect(kids / cap).toBeGreaterThan(epic.dueWeeks!);
  });
  it('cites the incident from ADR-007 through a placeholder and records the decision on a done Platform issue', () => {
    const inc = plan.issues.find((i) => i.labels.includes('incident'))!;
    expect(inc.summary).toBe('INCIDENT: checkout latency spike caused by Redis eviction storm');
    const adr = plan.pages.find((p) => p.title === 'ADR-007: Remove Redis from checkout path')!;
    expect(adr.body).toContain(`{{${inc.ref}}}`);
    expect(plan.issues.find((i) => i.done && i.comment === 'We decided to remove Redis from checkout; see ADR-007')?.project).toBe('CORE');
  });
  it('never seeds the reversal issue, which is created live in the demo', () => {
    expect(plan.issues.some((i) => /add redis/i.test(i.summary))).toBe(false);
  });
  it('labels everything, keeps refs unique, epics due 3–6 weeks out with 4–8 children', () => {
    expect(new Set(plan.issues.map((i) => i.ref)).size).toBe(plan.issues.length);
    expect(plan.issues.every((i) => i.labels.includes('parley-seed'))).toBe(true);
    for (const e of plan.issues.filter((i) => i.type === 'Epic')) {
      expect(e.dueWeeks).toBeGreaterThanOrEqual(3); expect(e.dueWeeks).toBeLessThanOrEqual(6);
      const n = plan.issues.filter((i) => i.parent === e.ref).length;
      expect(n).toBeGreaterThanOrEqual(4); expect(n).toBeLessThanOrEqual(8);
    }
    expect(plan.projects.map((p) => p.key)).toEqual(['PAY', 'CORE', 'APP']);
    expect(plan.settings).toMatchObject({ enabledProjects: ['PAY', 'CORE', 'APP'], enabledSpaces: ['ENG'] });
  });
});

function fakeApi() {
  const s = { projects: new Set<string>(), issues: new Map<string, { key: string; project: string }>(), links: [] as string[],
    done: [] as string[], comments: [] as string[], spaces: new Set<string>(), pages: new Map<string, string>(), foreign: new Set<string>() };
  let n = 0;
  const api: SeedApi = {
    async myself() { return 'acc-1'; },
    async projectExists(k) { return s.projects.has(k); },
    async hasForeignIssues(k) { return s.foreign.has(k); },
    async createProject(p) { s.projects.add(p.key); },
    async seedIssues(project) { return new Map([...s.issues].filter(([, v]) => v.project === project).map(([sum, v]) => [sum, v.key])); },
    async createIssue(i) { const key = `${i.project}-${++n}`; s.issues.set(i.summary, { key, project: i.project }); return key; },
    async link(blocker, blocked) { s.links.push(`${blocker}>${blocked}`); },
    async linkExists(blocker, blocked) { return s.links.includes(`${blocker}>${blocked}`); },
    async markDone(key) { if (!s.done.includes(key)) s.done.push(key); },
    async comment(key, text) { s.comments.push(`${key}:${text}`); },
    async hasComment(key, text) { return s.comments.includes(`${key}:${text}`); },
    async spaceId(k) { return s.spaces.has(k) ? `sp-${k}` : null; },
    async createSpace(sp) { s.spaces.add(sp.key); return `sp-${sp.key}`; },
    async pageExists(_sid, title) { return s.pages.has(title); },
    async createPage(_sid, title, body) { s.pages.set(title, body); },
  };
  return { s, api };
}

describe('runSeed', () => {
  it('creates everything, fills placeholders with real keys, and is idempotent', async () => {
    const { s, api } = fakeApi();
    await runSeed(plan, api, () => {});
    const counts = () => [s.projects.size, s.issues.size, s.links.length, s.comments.length, s.pages.size, s.done.length];
    const first = counts();
    expect(first[1]).toBe(plan.issues.length);
    const inc = s.issues.get('INCIDENT: checkout latency spike caused by Redis eviction storm')!.key;
    expect(s.pages.get('ADR-007: Remove Redis from checkout path')).toContain(inc);
    expect(s.pages.get('ADR-007: Remove Redis from checkout path')).not.toContain('{{');
    await runSeed(plan, api, () => {});
    expect(counts()).toEqual(first);
  });
  it('refuses, before creating anything, to seed into an existing project that holds other data', async () => {
    const { s, api } = fakeApi();
    s.projects.add('CORE'); s.foreign.add('CORE');
    await expect(runSeed(plan, api, () => {})).rejects.toThrow(/CORE already exists with issues Parley did not create/);
    expect([s.projects.size, s.issues.size]).toEqual([1, 0]);
  });
});
