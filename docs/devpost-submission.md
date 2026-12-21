# Devpost submission — Parley (Codegeist 2026)

Ready-to-paste copy for the Devpost form. Fill the two bracketed fields at submit time, then remove the brackets.

- **Install link (judges):** [paste the Forge share/install link]
- **Demo video (public YouTube, under 5 min):** [paste the YouTube link]

---

## Name and tagline

**Parley** — Context is *why*. A Jira app that remembers why teams decided things, has AI delegates negotiate cross-team conflicts into a deal a person approves, and forecasts the slip risk of each deal.

## Category

**Apps for Software Teams**

## Bonus prizes selected

- **Best Agents — Rovo/Assignable agents** (write-up below)
- **Best apps with Teamwork Graph integration** (write-up below)

*(Rules allow one bonus win per submission; we are eligible for both and have written up both.)*

---

## Inspiration

Every system of record knows *what* happened. None of them remember *why*. A team removes Redis from checkout after an outage, the ADR is written, the work ships — and six months later someone opens "Add Redis cache to checkout" and nobody remembers the incident, the rejected alternatives, or who decided. Meanwhile the other half of coordination is worse: teams depend on each other, plans collide, and the fix is another meeting.

The Codegeist 2026 theme is context. We read that as three tenses of the same brain: **memory** (why did we decide this?), **judgment** (what should we do now?), and **foresight** (what will happen if we do?). Parley is one app where each faculty feeds the next: recorded decisions become hard constraints on the negotiation; the forecast scores each proposed deal; the approved deal becomes a new decision with evidence.

## What it does

Parley has three surfaces, all inside Jira.

**Decision Black Box (memory).** Parley watches enabled Jira projects and Confluence spaces. When an issue or page records a decision, it reconstructs a structured record — statement, rationale, who, when, rejected alternatives, evidence — and verifies every citation exists and that the reader can open it. When new work would reverse an active decision, the issue panel says so, with the decision and its evidence, and offers two honest paths: *Reconsider this issue*, or *Override with a reason* (which records a linked superseding decision).

**Summit (judgment — the hero).** Parley forecasts each team's epics, finds cross-team collisions (a blocker forecast to finish after the dependent's due date, overloaded teams), and convenes one Claude delegate per team. Delegates state positions with citations, a neutral Chair proposes a deal, delegates counter for up to three rounds, and deterministic validation checks that every citation resolves, the operations are legal Jira changes, capacity holds, and no active decision is violated without an explicit justified override. The deal appears as a diff with a forecast delta and Approve / Reject. Approving applies the changes as the approving user; rejecting changes nothing. A nightly summit can run at 2 AM so a deal is waiting in the morning.

**Time Machine (foresight).** A 2,000-run Monte Carlo forecast of epic slip risk using each team's real pace (resampled from changelog throughput) and sampled scope growth. It scores each deal before and after. A **What if?** simulator in the Forecast tab lets you move one lever on an epic — due date, de-scope, team pace, or ignore blockers — and re-runs the same 2,000 futures with the same random draws, updating every bar and slip risk live as before → after. The tab also shows the backtest on real Apache Kafka release history: 23 minor releases, 7,359 issues, 62 snapshots. When it put slip risk at 30% or more, all 21 of those releases slipped. (Overall hit rate 59.7%, Brier 0.312; the base rate is 62.9%, so we present it as an alarm and a negotiation input, not as a standalone predictor.)

**Summit Chair (Rovo).** A Rovo agent and five reusable actions let you ask in chat: "Why is this issue like this?", "Would adding Redis reverse a decision?", "Explain last night's deal", "Run a summit." It is read-only and always links back to Parley for approval.

**Teamwork Graph.** The Why panel reads the issue's parent, blockers, blocked and linked work from the Teamwork Graph API, surfaces decisions recorded on that related work, and names the owners and contributors behind page-sourced decisions — showing only what the viewer can open.

## How we built it

All in Forge, all on Atlassian (Runs-on-Atlassian eligible, no external server or egress).

- **Backend:** TypeScript Forge app. Resolvers only do fast work; all LLM work runs in async queue consumers (`decision-extract`, `summit-round`, `history-scan`) with 300–900 s timeouts, so no single invocation nears a limit.
- **AI:** Forge LLMs — Claude Haiku for the decision prefilter/classifier, Claude Sonnet for reconstruction, reversal judgment and the negotiation personas.
- **State:** Forge SQL (MySQL) for decisions, evidence, summits, turns, deals, reversals and forecasts; Forge KV for settings and budget.
- **Live UI:** Custom UI (React + `@forge/bridge`); summit turns stream over Forge Realtime. Four tabs — Review, Decisions, Forecast, Settings — plus an issue panel.
- **Rovo:** `rovo:agent` "Summit Chair" with five `rovo:action` tools, all read-only, identity and access from `asUser`.
- **Teamwork Graph:** curated queries as the signed-in user (`read:graph:issue:jira`, `read:graph:page:confluence`, `read:graph:user:atlassian`), with graceful fallback if the graph is unavailable.
- **Determinism where it matters:** citation verification, deal validation, permissions and the forecast are plain code with unit tests, not model output. 172 tests cover the protocol, validator, Monte Carlo, backtest, citations, budget, permissions and Rovo actions.

## Challenges we ran into

- **Making agents safe to trust in a system of record.** Every citation is verified before storage and before a deal can be approved; unverified decisions are stored but never constrain a summit; Rovo actions are read-only; nothing touches Jira without a human approving a specific diff.
- **Permissions in a multi-team app.** Decisions are filtered per viewer; Summit and Forecast fail closed unless the user can browse every team project; reversal overrides require edit access to the flagged issue and sight of the decision.
- **Forecast honesty.** Our first backtest hit only 43.5% because the model assumed no new work arrives. Adding per-epic scope growth from past arrivals moved hit rate to 59.7% and Brier from 0.522 to 0.312 with no tuning. We still report the base rate (62.9%) beside it and only headline the 21/21 result at the ≥30% alarm threshold.
- **Forge constraints.** Resolver timeouts (queues + Realtime instead), Forge SQL rejecting bound `LIMIT` (clamped inline integer), a 16-char column truncating claim tokens (shortened and tested), and Teamwork Graph being as-user only (read path lives in the UI resolver).

## Accomplishments we are proud of

- Three faculties working end to end on live site data: a reversal caught, an overnight summit negotiated with citations, a deal scored by the forecast, approved with one click, applied to Jira, and logged as a decision.
- A forecast that is honest about its limits and still gives a sharp, reproducible signal on real public data.
- An app that looks and behaves like a review tool, not a chat wrapper — and a Rovo agent that is a front door to the same governed actions.
- 172 passing tests, a passing typecheck, and a full demo that can be recreated on any site with one seed command or a history scan.

## What we learned

Context is not a bigger prompt — it is a durable record with provenance. The hardest and most valuable part was deciding what the AI is *not* allowed to do: invent a citation, override a decision silently, or change Jira without a person approving a diff.

## What's next for Parley

- Teamwork Graph connector to write Decision objects into the graph as first-party context for every Rovo agent.
- Bitbucket PR reversal checks (same decision records, new trigger).
- Richer deal editing and renegotiation.
- Marketplace listing.

## Built with

`forge`, `forge-sql`, `forge-kvs`, `forge-llm`, `forge-realtime`, `forge-bridge`, `rovo:agent`, `rovo:action`, `teamwork-graph-api`, `react`, `typescript`, `vitest`

---

## How this meets the main technology requirement

Parley is a Forge app that integrates with multiple Atlassian platform capabilities: **Jira** (global page, issue panel, issue and comment triggers, JQL/REST via `asUser`), **Confluence** (page triggers, page content reads, space watch), **Rovo** (`rovo:agent` + five `rovo:action` tools), and **Teamwork Graph** (curated graph queries). It uses Forge SQL, Forge KV, Forge LLMs, Forge Realtime, async queues, and a scheduled trigger. It runs entirely on Atlassian with no Forge Remote and no external egress.

## Testing instructions for judges

Full instructions are in `README.md` ("Try it"). In short:

1. Install via the install link, open **Apps → Parley**.
2. **Settings** → **Fill in the demo teams** → **Save settings** (Jira admin required).
3. Seed the demo world: `npm run seed` with `.env` set (see `.env.example`) — or use your own projects/spaces in Settings.
4. **Decisions** → **Scan history** to record the seeded ADR.
5. Create an issue "Add Redis cache to checkout" in `PAY` → open the **Why is this like this?** panel.
6. **Review** → **Run summit** → review the deal → **Approve and apply**.
7. In Rovo, ask the **Summit Chair** agent "Explain last night's deal".
8. **Forecast** → try the **What if?** levers on an epic, and scroll down to the backtest and calibration table.

No seed is required to use your own data: Parley degrades to clear empty states and works from whatever epics, dependencies and pages the site has.

---

## Bonus write-up: Best Agents (Rovo / Assignable agents)

Parley ships a `rovo:agent` (**Summit Chair**) and five reusable `rovo:action` tools: `parley-why-is-this`, `parley-check-reversal`, `parley-list-decisions`, `parley-explain-deal`, `parley-start-summit`. The agent is the human front door to the same governed backend the UI uses:

- It answers "why is this issue like this?", checks whether a proposed change reverses a recorded decision, lists and searches decisions, explains a pending deal (changes, forecast delta, decisions it respects), and convenes a summit — all with evidence links.
- It never changes Jira. Deals are approved or rejected only by a person in Parley; the agent returns the link to the deal card.
- Inputs are treated as model-made: identity and access come only from `asUser`, and actions fail closed on projects the user cannot browse.
- Decisions are named by title, never raw ids, and every answer cites the evidence the actions return.

## Bonus write-up: Best apps with Teamwork Graph integration

Parley consumes the Teamwork Graph API in the "Why is this like this?" issue panel, as the signed-in user, through curated queries (`read:graph:issue:jira`, `read:graph:page:confluence`, `read:graph:user:atlassian`):

- **Related work:** the issue's parent, blockers, blocked issues and linked items from the graph, matched against active recorded decisions so the panel shows decisions recorded on related work — not just on this issue.
- **People:** owners and contributors of the Confluence page behind a page-sourced decision, read from the graph.
- **Scoped to the viewer:** only items the viewer can open are shown ("From Teamwork Graph, showing only what you can open"). Graph failures degrade gracefully without breaking the panel.

It turns the graph into a decision-context surface: *this issue is governed by a decision made on the blocker it depends on, and here is who made it.*
