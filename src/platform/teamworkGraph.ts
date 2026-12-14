import api from '@forge/api';
import type { Person, Relation, RelatedItem } from '../handlers/graphContext';

/** Teamwork Graph runs as the viewing user only, so results already respect their permissions. */
async function twg(query: string, variables: Record<string, unknown>): Promise<any> {
  const r = await api.asUser().requestTeamworkGraph(query, variables);
  const body: any = await r.json();
  if (body?.errors?.length && !body.data) throw new Error(`TWG: ${body.errors.map((e: any) => e.extensions?.code ?? e.message).join('; ')}`);
  if (body?.errors?.length) console.warn('parley twg partial errors', JSON.stringify(body.errors).slice(0, 500));
  return body.data;
}
const nodes = (conn: any): any[] => (conn?.edges ?? []).map((e: any) => e?.node).filter(Boolean);

// The docs disagree on JiraWorkItem's text field (summary vs title); try the type page's spelling first.
const ITEM_FIELDS = ['key summary webUrl', 'key title webUrl', 'key'];
let itemFields: string | null = null;

export async function twgRelated(cloudId: string, issueId: string, kind: Relation): Promise<RelatedItem[]> {
  const id = `ari:cloud:jira:${cloudId}:issue/${issueId}`;
  for (const fields of itemFields ? [itemFields] : ITEM_FIELDS) {
    try {
      const data = await twg(`query parley_related($id: ID!) { jiraWorkItemHierarchy(id: $id, kinds: [${kind}]) { edges { node { __typename ... on JiraWorkItem { ${fields} } } } } }`, { id });
      itemFields = fields;
      return nodes(data?.jiraWorkItemHierarchy).filter((n) => n.key)
        .map((n) => ({ key: String(n.key), summary: String(n.summary ?? n.title ?? ''), url: String(n.webUrl ?? '') }));
    } catch (e) {
      if (itemFields) throw e;
      console.warn(`parley twg fields "${fields}" rejected: ${(e as Error).message}`);
    }
  }
  throw new Error('TWG: no usable JiraWorkItem fields');
}

export async function twgPeople(cloudId: string, pageId: string): Promise<Person[]> {
  const id = `ari:cloud:confluence:${cloudId}:page/${pageId}`;
  const q = (field: string) => `query parley_people($id: ID!) { ${field}(id: $id) { edges { node { __typename ... on AtlassianUser { accountId name } } } } }`;
  const [owners, contributors] = await Promise.all([twg(q('confluencePageOwners'), { id }), twg(q('confluencePageContributors'), { id })]);
  const out: Person[] = [];
  const add = (n: any, role: Person['role']) => { if (n.name && !out.some((p) => p.name === n.name)) out.push({ name: String(n.name), role }); };
  nodes(owners?.confluencePageOwners).forEach((n) => add(n, 'owner'));
  nodes(contributors?.confluencePageContributors).slice(0, 5).forEach((n) => add(n, 'contributor'));
  return out;
}
