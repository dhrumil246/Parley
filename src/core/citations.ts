import type { EvidenceRef } from './types';
import { HttpError, type JiraClient } from '../platform/jira';
import type { ConfluenceClient } from '../platform/confluence';

export interface CitationResolver { exists(ref: EvidenceRef): Promise<boolean>; urlFor(ref: EvidenceRef): string }

const id = (r: EvidenceRef) => `${r.type}:${r.key}`;

export async function verifyCitations(refs: EvidenceRef[], r: CitationResolver): Promise<{ valid: EvidenceRef[]; dropped: EvidenceRef[] }> {
  const unique = [...new Map(refs.map((x) => [id(x), x])).values()];
  const checks = await Promise.all(unique.map((x) => r.exists(x).catch(() => false)));
  return {
    valid: unique.filter((_, i) => checks[i]).map((x) => ({ ...x, url: r.urlFor(x) })),
    dropped: unique.filter((_, i) => !checks[i]),
  };
}

export function extractIssueKeys(text: string): string[] {
  return [...new Set(text.match(/\b[A-Z][A-Z0-9]+-\d+\b/g) ?? [])];
}

function isBitbucketPrUrl(url?: string): boolean {
  if (!url) return false;
  try { const u = new URL(url); return u.protocol === 'https:' && u.hostname === 'bitbucket.org'; } catch { return false; }
}

/** 404 → false; other errors propagate (verifyCitations counts them as dropped). */
export function makeResolver(jira: JiraClient, confluence: ConfluenceClient, decisionIds: Set<string>, siteUrl: string): CitationResolver {
  const found = (p: Promise<unknown>) => p.then(() => true, (e) => { if (e instanceof HttpError && e.status === 404) return false; throw e; });
  return {
    exists(ref) {
      switch (ref.type) {
        case 'jira-issue': return found(jira.get(`/rest/api/3/issue/${encodeURIComponent(ref.key)}?fields=summary`));
        case 'confluence-page': return found(confluence.get(`/wiki/api/v2/pages/${encodeURIComponent(ref.key)}`));
        case 'decision': return Promise.resolve(decisionIds.has(ref.key));
        case 'pr': return Promise.resolve(isBitbucketPrUrl(ref.url)); // ponytail: host check only; real PR lookup needs Bitbucket (spike-gated)
      }
    },
    urlFor(ref) {
      switch (ref.type) {
        case 'jira-issue': return `${siteUrl}/browse/${ref.key}`;
        case 'confluence-page': return `${siteUrl}/wiki/pages/viewpage.action?pageId=${ref.key}`;
        case 'decision': return `${siteUrl}/jira/apps/parley?decision=${ref.key}`;
        case 'pr': return isBitbucketPrUrl(ref.url) ? ref.url! : '';
      }
    },
  };
}
