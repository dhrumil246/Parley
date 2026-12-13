# Day-1 platform spikes (2026-12-13, dev site one-atlas-otqq.atlassian.net)

| Spike | Result | Notes |
|---|---|---|
| Forge LLMs | ✅ PASS | `chat()` from a web trigger. Models available: claude-haiku-5-5, claude-sonnet-5-5, claude-opus-5-5 (+ older). `MODEL_IDS` = fast `claude-haiku-5-5`, smart `claude-sonnet-5-5`. Manifest: `llm: - key, model: [claude]`. |
| Forge SQL | ✅ PASS | DDL must go through `migrationRunner.enqueue(name, ddl).run()` (`forgeMigrate()`); plain `prepare().execute()` for DML. Manifest `sql: - key: main, engine: mysql`. |
| KVS | ✅ PASS | `@forge/kvs` get/set, scope `storage:app`. |
| Async queue → consumer | ✅ PASS | `new Queue({key}).push({body})`; manifest `consumer: - key, queue, function`. Consumer ran within seconds. `timeoutSeconds` only allowed on consumer/scheduledTrigger functions. |
| Realtime | ⏳ pending | Needs a Custom UI subscriber — verified in Task 14. Publish call compiles and runs in the consumer without error. |
| Teamwork Graph | ⏳ researching | API shape being confirmed from docs before coding. |
| Bitbucket in same app | ❌ NO | `forge lint`: "Workspace scopes can not be used with site scopes". PR detection cut (spec allows). Demo reversal uses a Jira issue. |
| Runs on Atlassian | ⚠️ only blocker is the spike web trigger ("webtrigger module that can egress data"). Remove `spike-trigger` before submission. |

Tooling notes: Forge CLI 16.1 needs Node ≥ 22.23.4 (using 22.24.0 via nvm). tsconfig must not set `noEmit` (ts-loader bundling); typecheck uses `tsc --noEmit`.
