export type TwgResult<T> = { status: 'ok'; data: T[] } | { status: 'scope_missing'; scope: string } | { status: 'error'; message: string };

/** Teamwork Graph silently returns empty data when a scope is missing — check first so the UI can say so. */
export async function twgQuery<T>(_queryName: string, _vars: Record<string, unknown>, grantedScopes: string[], requiredScope: string,
  run: () => Promise<T[]>): Promise<TwgResult<T>> {
  if (!grantedScopes.includes(requiredScope)) return { status: 'scope_missing', scope: requiredScope };
  try { return { status: 'ok', data: await run() }; } catch (e) { return { status: 'error', message: (e as Error).message }; }
}
