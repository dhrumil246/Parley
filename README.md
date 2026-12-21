# Parley

**Context is *why*.** Parley is a Forge app for Jira that remembers why a team decided something, warns when new work reverses that decision, has one AI delegate per team negotiate cross-team plan conflicts into a deal a person approves, and scores each deal with a Monte Carlo forecast of slip risk.

Every system of record knows *what* happened. Parley is the record of *why*, and the place where that context is used.

| Faculty | Tense | What it does |
|---|---|---|
| **Decision Black Box** | Past | Records decisions from Jira issues and Confluence pages with verified evidence. Flags work that reverses one. |
| **Summit** (the hero) | Present | One Claude delegate per team negotiates cross-team conflicts. Every term cites evidence and respects past decisions. A human approves; then Jira changes. |
| **Time Machine** | Future | A Monte Carlo forecast of epic slip risk, using each team's real pace and sampled scope growth. Scores deals before/after and is backtested on real Apache Kafka history. |

Built for engineering managers and team leads in multi-team software orgs. Category: **Apps for Software Teams**.

---

## Try it (judges)

1. **Install** from the install link on the Devpost submission page. Choose your Atlassian site and approve the scopes.
2. In Jira, open **Apps → Parley**.
3. Open the **Settings** tab (you need Jira admin rights):
   - Click **Fill in the demo teams** (Payments/`PAY`, Platform/`CORE`, Mobile/`APP`, Confluence space `ENG`) and **Save settings**.
4. Pick a data path:
   - **Demo data.** Copy `.env.example` to `.env`, set `ATLASSIAN_EMAIL`, an API token (`https://id.atlassian.com/manage-profile/security/api-tokens`) and `SITE_URL` (e.g. `https://your-site.atlassian.net`), then run `npm install && npm run seed`. This creates the three projects, epics with due dates, cross-team blocks, the Redis incident issue, and the Confluence ADR "ADR-007: Remove Redis from checkout path". It is safe to run twice.
   - **Or your own data.** In Settings, add the Jira projects and Confluence spaces to watch. On the **Decisions** tab, click **Scan history** to read the last 90 days (capped at 200 issues + 50 pages).
5. On the **Decisions** tab, click **Scan history** (demo path only) so ADR-007 is recorded from the seeded page and comment.

### Walk the demo arc

1. **Reversal.** Create an issue "Add Redis cache to checkout" in `PAY` (or any watched project). Within seconds Parley records a reversal flag. Open the issue and see the **Why is this like this?** panel: the banner "This issue may reverse 'Remove Redis from checkout path'", the decision with its rationale, rejected alternatives and evidence links, and **Related work** from Teamwork Graph. Choose **Override with a reason** to record a linked superseding decision, or **Reconsider this issue**.
2. **Summit.** On the **Review** tab, click **Run summit**. Delegates state positions, the Chair proposes, delegates counter, and the deal is validated and forecast-scored. Turns stream into the **Negotiation** tab as they happen.
3. **Review the deal.** The **Changes** tab shows typed operations as a diff, each with a rationale and evidence chips. The checks box confirms every issue exists, every citation resolves, capacity holds, which decisions it respects or explicitly overrides, and the expected-slip delta (before → after). **Forecast impact** shows per-epic slip risk before/after.
4. **Approve.** Click **Approve and apply**. The changes are applied as *you*, with your Jira permissions, and the deal itself is recorded as a decision. **Reject** changes nothing in Jira.
5. **Ask the Summit Chair (Rovo).** In Rovo, find the **Summit Chair** agent and try: "Why is this issue like this?", "Would adding a Redis cache to checkout reverse a decision?", "What has the team decided about checkout?", "Explain last night's deal", "Run a summit on our cross-team conflicts".
6. **What if?** On the **Forecast** tab, pick an epic and drag a lever — push its due date out, de-scope issues, raise the team's pace, or ignore blockers — and watch slip risk and the timeline bars update. Scroll down for the backtest and calibration table.

---

## What is in the app

### Forge modules

| Module | Purpose |
|---|---|
| `jira:globalPage` **Parley** | Review (summits and deals), Decisions, Forecast, Settings. Custom UI (React) over `@forge/bridge`. |
| `jira:issuePanel` **Why is this like this?** | Decisions behind an issue, reversal banner with override/reconsider, Teamwork Graph related work. |
| `rovo:agent` **Summit Chair** | The conversational front door. Five read-only actions; never changes Jira. |
| `rovo:action` ×5 | `why-is-this`, `check-reversal`, `list-decisions`, `explain-deal`, `start-summit` — reusable tools any Rovo agent can call. |
| `trigger` | Jira issue created/updated/commented; Confluence page created/updated (`ignoreSelf: true`). |
| `scheduledTrigger` | Hourly tick; holds one nightly summit in the site-local 02:00 hour when enabled, deduped per day. |
| `consumer` ×3 | `decision-extract` (300 s), `summit-round` (900 s), `history-scan` (900 s). All LLM work runs in queues, never in a 25 s UI resolver. |
| `sql` | Forge SQL (MySQL): decisions, evidence, summits, turns, deals, reversals, forecasts. |
| `llm` | Forge LLMs (Claude): Haiku for detection/classification, Sonnet for reconstruction, reversal judgment and negotiation. |
| Realtime | `@forge/realtime` streams summit turns to the UI. |

### How the three faculties work

**Decision Black Box.** Event triggers prefilter changes and enqueue them. A cheap Haiku classifier decides whether a change records a decision. Sonnet reconstructs a structured record (title, statement, rationale, decidedBy, decidedAt, alternatives rejected, evidence, confidence). Deterministic code verifies every evidence reference exists and that the viewer can open it; unresolvable citations are dropped, and a record with no surviving evidence is stored `unverified` and never constrains a summit. Reversal detection retrieves candidate decisions by keyword/entity overlap, asks a Sonnet judge, and surfaces a banner in the issue panel (optionally a neutral Jira comment, off by default and per-project). An override creates a new linked decision.

**Summit.** Cross-team conflicts come from dependency links whose blocker is forecast to finish after the dependent's due date, plus overloaded teams. One Sonnet persona per team receives a context packet (epics, due dates, pace, blockers, active decisions as hard constraints). Rounds run as separate queue events: positions → Chair proposal → counter/accept (up to 3 rounds). Deterministic validation checks citations resolve, operations are legal Jira changes, capacity math holds, and no active decision is violated without an explicit justified override. The forecast scores the deal against status quo. Operations: reassign, change due date, move sprint, de-scope, add link, create follow-up issue.

**Time Machine.** 2,000-run Monte Carlo. Remaining work is the epic's open children; per-team throughput is resampled from real changelog history when ≥4 weeks exist, otherwise from the configured capacity (blended with a prior and visibly marked "estimated"). Each open epic also gains sampled weekly scope growth from the past 12 weeks of arrivals (epics under 3 weeks old get no growth estimate). Dependency links propagate finish dates.

The **Forecast** tab has a **What if?** simulator: move one lever on an epic — its due date, how many open issues to de-scope, the team's pace, or ignore its blockers — and the same 2,000 futures are re-run with the same random draws. Every bar and slip risk updates live as *before → after*, so a delta reflects only the change. Below the table, a **backtest panel** shows the Apache Kafka results (below) and the calibration table.

---

## Rovo: Summit Chair

The agent's prompt keeps it inside the actions: name decisions by title, always link evidence, never invent a decision/date/owner/issue, and never change Jira. Deals are approved or rejected only by a person in Parley; the agent returns the Parley link. Action inputs are treated as model-made: identity and access come only from `asUser` calls, and every action fails closed on projects the user cannot browse.

This makes Parley a **Best Agents** entry: `rovo:agent` plus five reusable `rovo:action` tools.

## Teamwork Graph

The Why panel enriches an issue with context the issue alone does not show, read from the Teamwork Graph API as the signed-in user (curated queries for parent, blocked-by, blocks and linked work, plus page owners/contributors):

- **Related work** — parent, blockers, blocked and linked items, and any active decisions recorded on them (excluding decisions already shown for this issue).
- **People** — who owns or contributed to the Confluence page behind a page-sourced decision.

Only items the viewer can open are shown ("From Teamwork Graph, showing only what you can open"). Graph failures never break the panel; it falls back to an unavailable note. Scopes: `read:graph:issue:jira`, `read:graph:page:confluence`, `read:graph:user:atlassian`.

This makes Parley a **Best apps with Teamwork Graph integration** entry: it consumes data from the Teamwork Graph API.

---

## The forecast and its backtest

The backtest replays Apache Kafka's public Jira history: 23 minor releases (2.1.0–4.4.0), 7,359 issues, n = 62 snapshots (8/4/2 weeks before each reconstructed target date). Scope growth was added and the same data re-run with no tuning:

| metric | without growth | with growth |
|---|---|---|
| hit rate (pSlip ≥ 0.5 called it) | 0.435 | **0.597** |
| Brier score | 0.522 | **0.312** |
| base rate (share that slipped) | 0.629 | 0.629 |

Honest reading: 59.7% is still below always guessing "slip" (62.9%), so the backtest is not a headline accuracy claim. The defensible claim is at the alarm end: **when the forecaster put slip risk at 30% or more, 21 of 21 releases slipped.** Its weak spot is the low end (40% of the 35 scored under 10% still slipped), so in Parley the forecast is an input to the negotiation and the deal review, not a standalone predictor.

Reproduce: `npx tsx scripts/build-backtest.ts` (add `--refresh` to re-download the dataset into `data/kafka-history.json`). Output: `static/app/public/backtest.json`. Details: `docs/spikes.md`.

---

## Trust, permissions and spend

- **Nothing changes in Jira without a person approving it.** Deals are applied by the approving user (`asUser`); Rovo actions are read-only.
- **Every claim links to its source.** Citations are verified deterministically before a decision is stored or a deal is accepted; unresolvable citations are dropped.
- **Permissions follow the viewer.** Decisions and evidence are filtered per user; Summit and Forecast resolvers fail closed unless the user can browse every team project.
- **Admin-only settings.** Watch lists, nightly summit, kill switch and the daily token cap are editable only by Jira admins.
- **Spend is capped.** A per-install daily token cap and kill switch apply; the header shows tokens left today.
- **Runs on Atlassian.** No Forge Remote, no external egress; data lives in Forge SQL and KV.

---

## Local development

Requires Node ≥ 22.23.4 (Forge CLI 16.1) and the Forge CLI logged in.

```bash
npm install                 # root: backend + tests
npm test                    # 172 tests (vitest)
npm run typecheck           # tsc --noEmit
cd static/app && npm install && npm run build   # Custom UI → static/app/dist
npx tsx scripts/build-backtest.ts               # backtest → static/app/public/backtest.json
npm run seed                # seed the demo world on your site (.env required)
forge deploy -e production  # deploy
```

`forge lint` must pass. The app has no web triggers by design (keeps Runs-on-Atlassian eligibility).

### Repo map

```
manifest.yml              Forge modules, permissions, scopes
src/core/                 pure logic: decisions, summit protocol/validator, forecast, citations, budget
src/platform/             Forge adapters: jira, confluence, llm, sql, kvs, queue, realtime, teamworkGraph, workLoader
src/db/                   Forge SQL repositories
src/handlers/             pipeline, service, rovo actions, scheduled tick, graph context, deps
src/index.ts              resolver definitions, triggers, queue consumers, Rovo actions
static/app/               Custom UI (React): Review, Decisions, Forecast, Settings, WhyPanel
scripts/                  seed (demo world), build-backtest
data/                     bundled Apache Kafka history for the backtest
docs/                     spikes and backtest notes, Devpost submission text, video script
```

Testing instructions and submission write-up: `docs/devpost-submission.md`. Video script and shot list: `docs/video-script.md`.
