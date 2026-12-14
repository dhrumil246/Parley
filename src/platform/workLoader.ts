import type { JiraClient } from './jira';
import type { Settings, Team, WorkBucket } from '../core/types';
import { throughputSamples, weeklyResolvedFromChangelog, growthSamples } from '../core/forecast/throughput';

type JiraIssue = { key: string; fields: Record<string, any> };

// ponytail: single page of 100 per query; paginate with nextPageToken if real sites exceed it.
async function search(jira: JiraClient, jql: string, fields: string[]): Promise<JiraIssue[]> {
  const r = await jira.post<{ issues: JiraIssue[] }>('/rest/api/3/search/jql', { jql, fields, maxResults: 100 });
  return r.issues ?? [];
}

const blockers = (i: JiraIssue): string[] =>
  (i.fields.issuelinks ?? []).filter((l: any) => l.type?.name === 'Blocks' && l.inwardIssue).map((l: any) => l.inwardIssue.key);

export async function loadWork(settings: Settings, jira: JiraClient, now: string = new Date().toISOString().slice(0, 10)):
  Promise<{ teams: Team[]; buckets: WorkBucket[]; samplesByTeam: Record<string, number[]>; estimated: boolean; growthByBucket: Record<string, number[]> }> {
  const teams = settings.teams;
  const epicTeam = new Map<string, string>();
  const epics: JiraIssue[] = [];
  for (const t of teams) {
    for (const e of await search(jira, `project = "${t.projectKey}" AND issuetype = Epic AND duedate is not EMPTY AND statusCategory != Done`, ['summary', 'duedate', 'issuelinks', 'created'])) {
      epics.push(e); epicTeam.set(e.key, t.id);
    }
  }
  const children = epics.length
    ? await search(jira, `parent in (${epics.map((e) => e.key).join(',')}) AND statusCategory != Done`, ['parent', 'issuelinks'])
    : [];
  const epicOf = new Map<string, string>(epics.map((e) => [e.key, e.key]));
  for (const c of children) epicOf.set(c.key, c.fields.parent?.key);

  const buckets: WorkBucket[] = epics.map((e) => {
    const kids = children.filter((c) => c.fields.parent?.key === e.key);
    const deps = new Set<string>();
    for (const i of [e, ...kids]) for (const k of blockers(i)) {
      const blockingEpic = epicOf.get(k);
      if (blockingEpic && blockingEpic !== e.key) deps.add(blockingEpic);
    }
    return { id: e.key, teamId: epicTeam.get(e.key)!, title: e.fields.summary, targetDate: e.fields.duedate,
      remaining: kids.length, dependsOn: [...deps], issueKeys: kids.map((k) => k.key) };
  });

  const samplesByTeam: Record<string, number[]> = {};
  let estimated = false;
  for (const t of teams) {
    const resolved = await search(jira, `project = "${t.projectKey}" AND resolved >= -12w`, ['resolutiondate']);
    const bins = weeklyResolvedFromChangelog(resolved.map((r) => r.fields.resolutiondate), 12, now);
    const firstActive = bins.findIndex((n) => n > 0);
    const s = throughputSamples(firstActive < 0 ? [] : bins.slice(firstActive), t.capacityPerWeek);
    samplesByTeam[t.id] = s.samples;
    estimated ||= s.estimated;
  }
  // Scope growth per epic: children created over the last 12 weeks, any status.
  const growthByBucket: Record<string, number[]> = {};
  if (epics.length) {
    const recent = await search(jira, `parent in (${epics.map((e) => e.key).join(',')}) AND created >= -12w`, ['parent', 'created']);
    for (const e of epics) {
      const g = growthSamples(recent.filter((c) => c.fields.parent?.key === e.key).map((c) => c.fields.created), e.fields.created, now);
      if (g.length) growthByBucket[e.key] = g;
    }
  }
  return { teams, buckets, samplesByTeam, estimated, growthByBucket };
}
