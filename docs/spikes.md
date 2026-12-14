# Day-1 platform spikes (2026-12-13, dev site one-atlas-otqq.atlassian.net)

| Spike | Result | Notes |
|---|---|---|
| Forge LLMs | ✅ PASS | `chat()` from a web trigger. Models available: claude-haiku-5-5, claude-sonnet-5-5, claude-opus-5-5 (+ older). `MODEL_IDS` = fast `claude-haiku-5-5`, smart `claude-sonnet-5-5`. Manifest: `llm: - key, model: [claude]`. |
| Forge SQL | ✅ PASS | DDL must go through `migrationRunner.enqueue(name, ddl).run()` (`forgeMigrate()`); plain `prepare().execute()` for DML. Manifest `sql: - key: main, engine: mysql`. |
| KVS | ✅ PASS | `@forge/kvs` get/set, scope `storage:app`. |
| Async queue → consumer | ✅ PASS | `new Queue({key}).push({body})`; manifest `consumer: - key, queue, function`. Consumer ran within seconds. `timeoutSeconds` only allowed on consumer/scheduledTrigger functions. |
| Realtime | ⏳ pending | Needs a Custom UI subscriber — verified in Task 14. Publish call compiles and runs in the consumer without error. |
| Teamwork Graph (read) | 📄 docs confirmed, live test in Task 15 | `api.asUser().requestTeamworkGraph(query, vars, null, null, {})` or `requestTeamworkGraph` from `@forge/bridge`. **asUser only** (asApp undocumented) → usable from UI resolvers, not background triggers. Per-type scopes (`read:graph:issue:jira`, `read:graph:page:confluence`, `read:graph:user:atlassian`); missing scope = silent empty. Curated queries: `jiraWorkItemDevelopmentArtifacts`, `jiraWorkItemHierarchy`, `jiraWorkItemComments`, `confluencePageContributors`… No curated "pages linked to issue" — needs a persisted Cypher query (`customQuery(queryKey)`). |
| Teamwork Graph (write / connector) | ⚠️ likely blocked | `graph:connector` module + `@forge/teamwork-graph` `graph.setObjects`, object type `atlassian:document`. Reportedly EAP-gated; Jira-installed apps only. Task 20 stays a stretch; attempt only after Task 19. |
| Bitbucket in same app | ❌ NO | `forge lint`: "Workspace scopes can not be used with site scopes". PR detection cut (spec allows). Demo reversal uses a Jira issue. |
| Runs on Atlassian | ✅ eligible (v2.2.0) after removing the spike web trigger. Rule: no web triggers in Parley. |

Tooling notes: Forge CLI 16.1 needs Node ≥ 22.23.4 (using 22.24.0 via nvm). tsconfig must not set `noEmit` (ts-loader bundling); typecheck uses `tsc --noEmit`.

## Kafka backtest (Task 9, 2026-12-14)

`npx tsx scripts/build-backtest.ts` on Apache Kafka's public Jira: 23 minor releases (2.1.0–4.4.0), 7,359 issues, n = 62 snapshots (8/4/2 weeks before each release's target).

| metric | value |
|---|---|
| n | 62 |
| hitRate (pSlip ≥ 0.5 called it) | 0.435 |
| brier | 0.522 |
| base rate (share that slipped) | 0.629 |

Below the 0.6 bar: **not for the video as a headline.** The forecaster reads ticket backlog vs throughput; Kafka's slips come from the release process (freeze, RC votes), which tickets don't show, so it predicts "on time" (p < 0.1) for 53 of 62. When it did flag risk (p ≥ 0.1, 9 snapshots), all 9 slipped.
Limits: target dates are reconstructed (previous release + median earlier gap), and fixVersion is often set at resolution, so scope is seen with hindsight.

### Update 2026-12-14: scope growth

The forecaster assumed no new work arrives. Added scope growth: each open epic gains its own sampled weekly arrivals (issues created per week over the past 12 weeks, past data only). Same data, same snapshots, no tuning:

| | without growth | with growth |
|---|---|---|
| hitRate | 0.435 | **0.597** |
| brier | 0.522 | **0.312** |

When it puts slip risk at 30% or more, all 21 of those releases slipped. Its weak spot is the low end: 40% of the 35 it scored under 10% still slipped. Still below always guessing "slip" (0.629 hit, Brier 0.233), so the backtest stays out of the headline. Defensible claim: "flags at 30%+ slipped 21 of 21 times on Kafka history". In Parley, an epic's first week of child issues counts as its plan, and epics under three weeks old get no growth estimate.
