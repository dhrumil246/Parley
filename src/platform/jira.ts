export interface JiraClient {
  get<T>(path: string): Promise<T>;
  post<T>(path: string, body: unknown): Promise<T>;
  put<T>(path: string, body: unknown): Promise<T>;
}
/** Thrown by client implementations for non-2xx responses. */
export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); this.name = 'HttpError'; }
}

/** Every product request goes through here: only product REST prefixes, no traversal, no fragments, no encoded dots. */
export function assertSafePath(path: string): void {
  const pathOnly = path.split('?')[0];
  if (!/^\/(rest|wiki\/(api|rest))\//.test(path) || /\.\.|%2e|#|\\/i.test(pathOnly) || /#/.test(path))
    throw new Error(`Unsafe product API path rejected: ${path.slice(0, 80)}`);
}

async function forgeRequest(product: 'jira' | 'confluence', as: 'app' | 'user', method: string, path: string, body?: unknown) {
  assertSafePath(path);
  const api = await import('@forge/api');
  const client = as === 'app' ? api.asApp() : api.asUser();
  const fn = product === 'jira' ? client.requestJira : client.requestConfluence;
  const res = await fn.call(client, api.assumeTrustedRoute(path), {
    method, headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new HttpError(res.status, `${method} ${path} → ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.status === 204 ? undefined : res.json();
}

const jiraClient = (as: 'app' | 'user'): JiraClient => ({
  get: (p) => forgeRequest('jira', as, 'GET', p) as never,
  post: (p, b) => forgeRequest('jira', as, 'POST', p, b) as never,
  put: (p, b) => forgeRequest('jira', as, 'PUT', p, b) as never,
});
export const jiraAsApp: JiraClient = jiraClient('app');
export const jiraAsUser = (): JiraClient => jiraClient('user');
export const confluenceRequest = forgeRequest;
