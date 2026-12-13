import { invoke, realtime } from '@forge/bridge';

// Plain resolvers return the body itself; the metadata wrapper only appears when a resolver opts in.
export const call = <T,>(name: string, payload?: Record<string, unknown>) => invoke<T>(name, payload) as Promise<T>;

/** Realtime carries refresh signals only; content is always refetched through resolvers. Polling backs it up. */
export function onSummitSignal(summitId: string, refresh: () => void, pollMs = 4000): () => void {
  let sub: { unsubscribe(): void } | null = null, closed = false;
  realtime.subscribeGlobal(`summit:${summitId}`, () => refresh())
    .then((s) => { if (closed) s.unsubscribe(); else sub = s; }).catch(() => {});
  const t = setInterval(refresh, pollMs);
  return () => { closed = true; sub?.unsubscribe(); clearInterval(t); };
}
