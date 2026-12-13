# Parley — design (Codegeist 2026)


## 1. Intent

Teams that depend on each other lose a lot of time to coordination: blocked work, renegotiated priorities, and decisions that get forgotten and then quietly reversed. Parley gives an organization three faculties, all built on Atlassian context:

- **Memory (Decision Black Box).** Records *why* things were decided, with citations, and warns when new work reverses a past decision.
- **Judgment (Summit), the hero feature.** One AI delegate per team negotiates cross-team conflicts overnight. Every term of the resulting deal cites evidence and respects past decisions. A human approves the deal with one click and Jira updates.
- **Foresight (Time Machine).** A Monte Carlo forecast of epic slip risk. It scores each proposed deal ("this deal: 0 predicted slips; status quo: 2") and proves its accuracy with a backtest on real historical Jira data.

**Who it's for:** engineering managers and team leads in multi-team software orgs. Category: **Apps for Software Teams**.

**Why now:** the hackathon theme is "context." "Context graphs / decision traces" and agent-to-agent work are the leading enterprise-AI ideas of 2026. Atlassian is pushing agents as teammates, Rovo credit consumption, and Teamwork Graph enrichment.

**Builder:** one person, strong in TypeScript and React. Ten days; the deadline is **Tue Dec 22, 2026, 12:00 PM PT**. The user wants the complete build, not a cut-down MVP.

## 2. Goals, non-goals, anti-goals

**Goals**
- A complete product experience with all three faculties working end to end on real site data, not a single hardcoded path. The judging rubric penalises the latter.
- Every AI claim is traceable to a real Jira issue, Confluence page, PR or decision record, or else the model says it doesn't know.
- One under-5-minute demo arc: reversal caught → overnight summit → forecast-scored deal → one-click approve → board rewires → backtest accuracy shown.
- Installable by judges from a share link with written setup steps.

**Non-goals**
- Representing individual people as agents. Delegates represent **teams**, which avoids the privacy problem of impersonating colleagues.
- Replacing Jira planning tools or building a general chat assistant.
- Multi-site or enterprise scale tuning.

**Anti-goals** (failure even if it technically works)
- Hallucinated or unresolvable citations.
- Any Jira change applied without explicit human approval.
- A demo that only works on the planted scenario.
- Long waits with a blank screen. Progress must stream.

## 3. Constraints (from research, Dec 2026)

- **Forge function limits.** UI resolvers time out at 25s. Async queue consumers and scheduled triggers run 55s by default, configurable up to 900s. All LLM work runs in queues, and progress is pushed to the UI with **Forge Realtime**.
- **Forge LLMs** (Claude Haiku, Sonnet and Opus via Bedrock) are billed to the developer with no free tier. The limits are 100 requests per minute per install and 500K tokens per minute per model. They must be enabled on the app.
- **Rovo:** `rovo:agent` and `rovo:action` are mature. Forge code cannot programmatically invoke a Rovo agent, so the negotiation is orchestrated by our own code calling Forge LLMs. Rovo is the human-facing front door.
- **Teamwork Graph API** is in Preview. Queries must use **curated or persisted queries**; raw Cypher is not available to new apps. Missing scopes return **empty results without an error**, so detect this and show a clear "scope not granted" state. Connectors can push external objects into the graph.
- **Runs on Atlassian:** no Forge Remote and no external egress, which keeps the label and simplifies installs. Approach A respects this.
- **Rules:** one grand prize plus at most **one** bonus can be won. You may select several bonuses. The video must be on public YouTube, under 5 minutes, with no copyrighted music.

## 4. Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A ✅ chosen** | All in Forge: Forge LLM delegates orchestrated in async queues, Realtime streaming to a Custom UI React full page, Rovo agent as the front door, Forge SQL storage | One codebase, no server to keep alive through February judging, simplest judge install, Runs-on-Atlassian eligible. Delegates are orchestrated prompts, not separate Jira identities. |
| B | `rovo:agentConnector` remote A2A agents on our own server | Most authentic "assignable agent teammates" story, but a solo builder would host and secure a server for 2 months and lose Runs-on-Atlassian. |
| C | Rovo agents only | No programmatic agent-to-agent calls, so the overnight negotiation is impossible. Rejected. |

The user chose **A** and the full scope.

## 5. Architecture

One Forge app (Jira + Confluence; Bitbucket is conditional, see §11).

```
Product events ─┐                       ┌─> Forge SQL (decisions, evidence, summits, turns, deals, forecasts)
Scheduled 02:00 ├─> Queues (≤900s) ─────┤
UI / Rovo action┘   ├ decision-extract  ├─> Forge LLM (Haiku: detect/classify · Sonnet: reason/negotiate)
                    ├ summit-round      ├─> Jira / Confluence REST · Teamwork Graph (curated queries; connector write)
                    └ forecast          └─> Realtime channel ──> Custom UI (React) live transcript / progress
```

**Forge modules (expected; the builder verifies exact names)**
- `jira:globalPage` "Parley": the main app, with tabs **Summit · Decisions · Forecast**.
- `jira:issuePanel` "Why is this like this?" and `confluence:contentBylineItem` "Why?"
- `rovo:agent` "Summit Chair" plus `rovo:action`s:
  - `startSummit`
  - `explainDeal`
  - `whyIsThis` (an issue or page)
  - `listDecisions`
  - `checkReversal` (free text or an issue)
- `trigger`s on issue created/updated, comment created, and page published/updated. `scheduledTrigger` runs the overnight summit.
- `consumer`s for the three queues.
- Stretch: a Teamwork Graph connector that writes Decision objects into the graph.

## 6. Components

### 6.1 Decision Black Box (memory)

**Detect.** Event triggers send changes to `decision-extract`. A cheap Haiku classifier decides whether the change records a decision. Examples:
- status moved to Won't Do or Done with a rationale comment
- priority or fix version changed
- a comment containing decision language
- an ADR-style Confluence page

There is also a manual "Record decision" action.

**Reconstruct why.** Sonnet receives an evidence packet: the issue, its comments, linked issues and pages, and Teamwork Graph neighbours. It produces a structured record:
- `title`
- `statement`
- `rationale`
- `decidedBy`
- `decidedAt`
- `alternativesRejected[]`
- `evidence[]` (keys and URLs only)
- `confidence`

**Verify.** Deterministic code checks that every evidence reference exists and that the user can see it. Unresolvable citations are dropped. A record with no surviving evidence is stored as `unverified` and is never used as a Summit constraint.

**Reversal detection.** On new or updated issues and pages:
1. Embedding-free retrieval: keyword and entity overlap against decision statements.
2. A Sonnet judge decides whether the change reverses an active decision.
3. If it does, post a comment or panel banner: "This reverses decision D-17 (Mar 3) … evidence … Override with reason / Reconsider."
4. An override creates a new linked decision.

**"Why?" panel.** Shows the decision history for the item, each entry with citations.

### 6.2 Summit (judgment, the hero)

**Teams and delegates.** A delegate is one Sonnet persona per team. A team is a Jira project, a board, or an Atlassian Team. The builder picks whichever the seeded data supports. Each delegate gets a **context packet**:
- the team's committed epics, due dates and capacity (from velocity)
- open blockers and dependencies (issue links)
- relevant active decisions, as hard constraints

**Conflict detection.** Find cross-team dependency links where the blocker's forecast finishes after the dependent's due date, plus over-capacity sprints. Each conflict becomes a summit agenda item.

**Protocol.** Each round is one queue event, so no single invocation nears the timeout.
1. **Positions.** Each delegate states its needs, offers and red lines, with citations.
2. **Proposal.** A neutral Chair (Sonnet) drafts a deal.
3. **Counter.** Delegates accept or counter, for up to N rounds (default 3).
4. **Validate.** Deterministic checks:
   - every citation resolves
   - the operations are legal Jira changes
   - capacity math holds
   - no active decision is violated unless the deal includes an explicit override with justification
5. **Score.** Time Machine compares predicted slips under the deal with the status quo.

**A deal** is a list of typed operations, each with a rationale and evidence:
- reassign an issue to a team
- change a due date
- move a sprint
- de-scope
- add a link
- create a follow-up issue

**Live view.** Turns stream over Realtime into a transcript UI showing who is speaking, the claim, and the evidence chips. Clicking a chip opens the item. The final deal card shows the operations as a diff, the forecast delta, and any decision overrides, with **Approve / Edit / Reject**.

**Approve.** Applies the operations as the approving user (`asUser`), records the deal itself as a Decision, and logs everything.

**Overnight.** The scheduled trigger runs at 02:00 site time. A morning banner reads "1 deal awaiting approval".

### 6.3 Time Machine (foresight)

**Model.** A Monte Carlo simulation of epic completion (2,000 runs):
- Per-team throughput is resampled from history (issues resolved per week, from the changelog).
- Remaining work is the epic's open child issues.
- Dependency links propagate finish dates.

The output is P(slip past due date) per epic. The simulation is deterministic code; no LLM.

**Deal scoring.** Rerun the model with the deal's operations applied and compare against the status quo.

**Backtest (credibility).** The dev site's seeded data has no real history, because Jira timestamps can't be backdated. So the backtest runs on a **bundled public historical dataset**: the builder picks one Apache Software Foundation Jira project (e.g. Kafka) and exports it. The test freezes the state at several past dates, predicts slips, and compares with what actually happened. It reports hit rate, Brier score and a calibration chart in the Forecast tab: "Backtested on N epics of real Apache Kafka history." Live forecasts use the site's own data, with a clear "low history" warning when it is thin.

### 6.4 Summit Chair (Rovo agent)

The conversational front door. Examples:
- "Start a summit about the Payments/Platform conflict"
- "Why is PAY-142 like this?"
- "Would adding Redis reverse anything?"
- "Explain last night's deal"

These call the actions above. The agent never applies Jira changes itself. It links to the deal card for approval.

## 7. Data (Forge SQL)

| Table | Columns |
|---|---|
| `decisions` | id, title, statement, rationale, decided_by, decided_at, status (active, superseded, unverified), source_ref, confidence, supersedes_id |
| `decision_evidence` | decision_id, ref_type, ref_key, url |
| `summits` | id, trigger (manual, scheduled), status, agenda (json), created_at |
| `summit_turns` | summit_id, round, speaker, content, citations (json) |
| `deals` | id, summit_id, operations (json), forecast_before, forecast_after, status, approved_by, approved_at |
| `forecasts` | scope_ref, run_at, p_slip, inputs_hash |
| `backtest_results` | Precomputed results for the bundled dataset; computed offline and shipped as a static asset if Forge SQL limits make it awkward |

## 8. Demo scenario (seeded, but not the only working path)

The repo includes a **seed script** that, through the REST API on the dev site:
- creates 3 teams/projects (Payments, Platform, Mobile)
- creates epics with due dates and cross-team dependency links
- adds a Confluence ADR "Remove Redis from checkout" that references incident INC-212, plus comments containing decisions

The judges' instructions say to run the seed script **or** use their own data.

**Video arc (under 5 minutes)**
1. The problem.
2. Someone creates "Add Redis cache to checkout", and the Black Box flags the reversal on the issue.
3. "Why?" panel.
4. The overnight summit replays live: delegates bargain, a delegate is blocked by the Redis decision, and the Chair finds an alternative.
5. The deal card shows forecast 2 slips → 0.
6. Approve; the board updates.
7. Rovo chat: "explain last night's deal".
8. The Forecast tab shows the backtest accuracy.
9. Close on the business value for Atlassian (below).

## 9. Business value pitch (for the Atlassian angle)

- Turns Teamwork Graph into memory of *why*, not just *what*. Decision objects are new first-party graph data.
- Agents as governed teammates. Every action is cited, auditable and human-approved, which matches Atlassian's agent identity and audit narrative.
- Drives Rovo usage: the Summit Chair agent and its actions are the front door.
- The customer outcome is fewer coordination meetings and fewer reversed decisions.

## 10. Bonus prize

Primary: **Best Agents** (`rovo:agent` + `rovo:action`). Also select **Teamwork Graph** if the connector write ships. Only one bonus can be won.

## 11. Risks and day-1 spikes

All of these are validated on day 1, before committing.
1. **Forge LLMs** can be enabled on the app and called from a queue consumer with Sonnet. *Fallback:* none viable inside Runs on Atlassian, so this is a must-pass.
2. **Realtime** publish from a consumer and subscribe in Custom UI. *Fallback:* poll a resolver every 2s.
3. **Teamwork Graph curated queries** return useful neighbours on the dev site. *Fallback:* build context from Jira and Confluence REST alone; TWG becomes enrichment only.
4. **Teamwork Graph connector write** for Decision objects. *Fallback:* drop it as a stretch goal and pursue Best Agents only.
5. **Bitbucket in the same app.** Can one Forge app span Jira + Confluence + Bitbucket PR events on the dev setup? *Fallback:* reversal detection on Jira issues and Confluence pages only. The demo uses an issue, not a PR.
6. **Forge SQL** availability and limits.
7. **LLM cost.** Estimate per summit and cap rounds and tokens.

## 12. Schedule (Dec 12 → Dec 22 noon PT)

| Day | Work |
|---|---|
| 1 (Dec 12–13) | Forge setup, dev site, the spikes in §11, seed script |
| 2–3 | Black Box: detect, reconstruct, verify, reversal, Why panel |
| 4–6 | Summit: conflict detection, protocol, validator, Realtime transcript UI, deal card, approve/apply |
| 7 | Time Machine: Monte Carlo, deal scoring, Apache backtest |
| 8 | Rovo agent and actions, scheduled overnight run, TWG connector (stretch) |
| 9 | Design polish, empty, error and loading states, install via share link on a **second** site, judge instructions |
| 10 (Dec 21) | Record and edit the video, write the Devpost submission. Submit by the morning of Dec 22. |

## 12a. Decisions from the builder check (calls made by Claude unless marked)

1. **Capacity and throughput with little history.** Each team gets a **capacity setting** (issues or points per week) on a settings page; the seed script fills it in. The forecast uses real changelog throughput where there are ≥4 weeks of history and otherwise falls back to the configured capacity, blended with a prior derived from the Apache dataset. Any number built on estimated capacity carries a visible "estimated" badge. Nothing is silently invented.
2. **Backfill.** A bounded, on-demand **"Scan history"** action per project: the last 90 days, capped at 200 issues plus 50 pages. It runs as a queue job with a progress bar. There is no automatic full crawl. Judge instructions offer the seed script **or** a scan.
3. **Automatic processing is opt-in.** Background decision detection runs only on projects and spaces enabled in settings. The nightly summit is **off by default** and turned on per site. Per-install daily token caps and a kill switch apply. Total budget $100; see §14.
4. **Reversal surfacing.** Always show a banner in the Parley issue panel. Posting a Jira comment is a per-project setting, off by default; it is enabled on the demo site for the video. This keeps the "no unapproved changes" anti-goal, because a comment is a notice and changes no work data.
5. **Backtest unit.** The Monte Carlo works on a generic **"work bucket with a target date"**: an epic (live) or a fix version with a release date (Apache backtest). The copy reads "Backtested on N real Apache Kafka releases."
6. **Cut order if time runs short** (last cut first): TWG connector write → Bitbucket PR detection → nightly scheduler (manual summit remains) → backtest calibration chart (keep the headline hit rate) → Rovo `listDecisions`/`checkReversal` actions. Never cut: reversal detection, live summit, validator, deal card with approve, the forecast delta, `startSummit`/`explainDeal`/`whyIsThis`.
7. **Deal "Edit"** means manual editing of the operations, then re-validation and a fresh forecast score. Renegotiating with the delegates is out of scope; "Reject with note" plus a new summit covers it.

## 13. Left to the builder

- Exact Forge module names and manifest details.
- Prompt wording.
- UI visual style (it must look like a finished product).
- How "team" maps to Jira entities on the dev site.
- Choice of Apache project for the backtest.
- Code layout and testing approach: deterministic parts (validator, Monte Carlo, citation resolver) get unit tests.

## 14. Open questions (for the user)

- ~~Final product name~~ → **Parley** (decided by user; quick trademark search before the video).
- ~~LLM budget~~ → **$100 total ceiling** (decided by user). Caps: per-install daily token cap sized so judges can't exceed ~$20 total; dev spend tracked against the remainder.
