/** `url` and `title` are always set server-side (resolver URL, packet title), never taken from model output. */
export type EvidenceRef = { type: 'jira-issue' | 'confluence-page' | 'decision' | 'pr'; key: string; url?: string; title?: string };
export type DecisionStatus = 'active' | 'superseded' | 'unverified';

export interface Decision {
  id: string; title: string; statement: string; rationale: string; decidedBy: string | null; decidedAt: string;
  status: DecisionStatus; sourceRef: EvidenceRef; sourceVersion: string; confidence: number; supersedesId: string | null;
  alternativesRejected: string[]; affectedKeys: string[]; evidence: EvidenceRef[];
}

export interface Team { id: string; name: string; projectKey: string; capacityPerWeek: number }
export interface WorkBucket { id: string; teamId: string; title: string; targetDate: string; remaining: number; dependsOn: string[]; issueKeys: string[] }
export interface BucketForecast { bucketId: string; pSlip: number; p50Finish: string; p85Finish: string }
export interface ForecastSummary { buckets: BucketForecast[]; expectedSlips: number; estimated: boolean }

type OpBase = { rationale: string; evidence: EvidenceRef[] };
export type Operation = OpBase & (
  | { kind: 'reassign'; issueKey: string; toTeamId: string }
  | { kind: 'changeDueDate'; issueKey: string; dueDate: string }
  | { kind: 'moveSprint'; issueKey: string; sprintId: number }
  | { kind: 'descope'; issueKey: string }
  | { kind: 'addLink'; fromKey: string; toKey: string; linkType: string }
  | { kind: 'createIssue'; projectKey: string; summary: string; description: string });

export interface DecisionOverride { decisionId: string; justification: string }
export interface ValidationError {
  code: 'citation_unresolved' | 'unknown_issue' | 'unknown_team' | 'capacity_exceeded' | 'decision_violated';
  message: string; ref?: string;
}
export type DealStatus = 'proposed' | 'contested' | 'invalid' | 'approved' | 'rejected';
export interface Deal {
  id: string; summitId: string; operations: Operation[]; respects: string[]; overrides: DecisionOverride[];
  forecastBefore: ForecastSummary | null; forecastAfter: ForecastSummary | null; status: DealStatus; errors: ValidationError[];
}

export type TurnKind = 'position' | 'proposal' | 'counter' | 'accept' | 'system';
export interface Turn { summitId: string; round: number; speaker: string; kind: TurnKind; content: string; citations: EvidenceRef[] }

export interface Conflict { id: string; kind: 'dependency' | 'overcapacity'; teamIds: string[]; bucketIds: string[]; description: string; evidence: EvidenceRef[] }

export interface Settings {
  enabledProjects: string[]; enabledSpaces: string[]; commentProjects: string[]; nightlySummit: boolean;
  killSwitch: boolean; dailyTokenCap: number; teams: Team[];
}
export const DEFAULT_SETTINGS: Settings = {
  enabledProjects: [], enabledSpaces: [], commentProjects: [], nightlySummit: false,
  killSwitch: false, dailyTokenCap: 400_000, teams: [],
};
