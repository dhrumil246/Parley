import type { Decision } from '../core/types';

export type Relation = 'PARENT' | 'BLOCKED_BY' | 'BLOCKS' | 'LINKED';
export interface RelatedItem { key: string; summary: string; url: string }
export interface Person { name: string; role: 'owner' | 'contributor' }
export interface GraphDeps {
  /** Teamwork Graph neighbours of the issue for one relation, as the viewer. */
  related: (kind: Relation) => Promise<RelatedItem[]>;
  decisions: () => Promise<Decision[]>;
  canSee: (d: Decision) => Promise<boolean>;
  /** Owners and contributors of a Confluence page, from Teamwork Graph. */
  people: (pageId: string) => Promise<Person[]>;
}
export interface GraphContext {
  status: 'ok' | 'unavailable';
  related: (RelatedItem & { kind: Relation; decisionIds: string[] })[];
  people: Record<string, Person[]>;
}

const KINDS: Relation[] = ['PARENT', 'BLOCKED_BY', 'BLOCKS', 'LINKED'];

/**
 * Context the issue alone doesn't show: decisions recorded on its parent, blockers and linked work, found through
 * Teamwork Graph, and who stands behind page-sourced decisions. Graph failures never break the panel.
 */
export async function graphContext(issueKey: string, deps: GraphDeps): Promise<GraphContext> {
  try {
    const perKind = await Promise.all(KINDS.map(async (kind) => (await deps.related(kind)).map((r) => ({ ...r, kind }))));
    const all = (await deps.decisions()).filter((d) => d.status === 'active');
    const visible = (await Promise.all(all.map(async (d) => ((await deps.canSee(d)) ? [d] : [])))).flat();
    const own = new Set(visible.filter((d) => d.affectedKeys.includes(issueKey)).map((d) => d.id));
    const seen = new Set<string>();
    const related = perKind.flat().filter((r) => r.key !== issueKey && !seen.has(r.key) && seen.add(r.key))
      .map((r) => ({ ...r, decisionIds: visible.filter((d) => !own.has(d.id) && d.affectedKeys.includes(r.key)).map((d) => d.id) }));
    const shown = new Set([...own, ...related.flatMap((r) => r.decisionIds)]);
    const people: Record<string, Person[]> = {};
    for (const d of visible) {
      if (!shown.has(d.id) || d.sourceRef.type !== 'confluence-page') continue;
      const ps = await deps.people(d.sourceRef.key).catch(() => []);
      if (ps.length) people[d.id] = ps;
    }
    return { status: 'ok', related, people };
  } catch (e) {
    console.warn('parley graph context unavailable', (e as Error).message);
    return { status: 'unavailable', related: [], people: {} };
  }
}
