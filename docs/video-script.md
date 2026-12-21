# Demo video — script and shot list

Target: **4:30**, hard limit 5:00. Public on YouTube. No copyrighted music (none is fine). Record in **real Jira** on the dev site, not the localhost preview. Record 1080p; check the browser zoom so text is readable.

The video must show: the full arc working end to end, the **Best Agents** bonus (Rovo agent + actions), and the **Teamwork Graph** bonus (Why panel related work). One clear problem, one audience, one story: **Context is *why*.**

## Prep checklist (before recording)

- [ ] Site is seeded (`npm run seed`) and Settings has the demo teams saved: Payments/`PAY`, Platform/`CORE`, Mobile/`APP`, space `ENG`; `PAY` enabled for reversal comments.
- [ ] Decisions tab shows ADR-007 "Remove Redis from checkout path" as **Active** with evidence and affected issues.
- [ ] No leftover open summits or "Add Redis cache to checkout" issue from a previous take. Delete prior takes' issues so the trigger fires fresh.
- [ ] Forecast tab opens and shows epic rows with slip risk; try one **What if?** drag so you know how long the re-simulation takes (about a second after the slider stops).
- [ ] Rovo panel open in a second tab with **Summit Chair** selected, conversation starters visible.
- [ ] Rehearse the summit once so you know how long the negotiation takes; if it runs long, cut in editing with a short time-lapse note ("negotiation continues…"), never fake turns.
- [ ] Check the UI in **light and dark** mode before recording; pick one and keep it consistent.
- [ ] Close notifications, hide bookmarks bar, clean Jira tabs.

## Shot list

### 0:00–0:20 — The problem (title card + Jira)

**On screen:** Title card "Parley — Context is *why*" then cut to the Jira board for `PAY`.

**Narration:** "Every system of record knows *what* happened. Almost none remember *why*. A team removes Redis after an outage, writes the ADR, ships the fix — and six months later someone reopens the same idea. Parley is a Jira app that remembers why a team decided something, has AI delegates negotiate cross-team conflicts, and forecasts the slip risk of each deal."

### 0:20–0:55 — Reversal caught (Black Box)

**On screen:** In `PAY`, create issue **"Add Redis cache to checkout"**. Wait a few seconds, reload/open the issue. The **Why is this like this?** panel shows the banner **"This issue may reverse 'Remove Redis from checkout path'"**.

**Click:** expand "The decision" — show statement, **Why**, **Ruled out** (larger Redis cluster; client-side retries), **Source** (Confluence page), **Evidence** chips. Click one evidence chip to show it opens the real issue/page.

**Narration:** "A developer proposes re-adding Redis. Parley detects it against the recorded decision, and the issue panel says so — with the rationale, the alternatives the team already rejected, and links to the evidence. Two honest choices: reconsider the issue, or override with a reason, which records a linked superseding decision."

### 0:55–1:15 — Teamwork Graph (bonus-specific)

**On screen:** In the same Why panel, scroll to **Related work** — "From Teamwork Graph, showing only what you can open" — showing the parent/blocker and decisions recorded on related work, and **People** on the page-sourced decision.

**Narration:** "And because context lives in the work around an issue, not just the issue, the panel reads Teamwork Graph: the blockers and related work, the decisions recorded on them, and the people behind the page that recorded the decision — scoped to what the viewer can open."

### 1:15–2:15 — The Summit (hero)

**On screen:** **Apps → Parley → Review**. Click **Run summit**. Show the new summit row going "Starting → Negotiating". Open **Negotiation** tab; let turns stream in (Forge Realtime). Show a delegate **position**, the Chair **proposal**, a **counter**, an **accept** — with evidence chips on each turn.

**Narration:** "Now the other half of coordination. Teams depend on each other, plans collide, and the fix is usually another meeting. A summit gives each team a delegate. It finds cross-team conflicts from the forecast and dependency links, and the delegates negotiate: positions, a proposal from a neutral Chair, counters, until they agree. Every claim cites an issue, a page, or a decision — and active decisions are hard constraints, so no delegate can quietly reverse one."

### 2:15–2:55 — Review the deal like a pull request

**On screen:** **Changes** tab. Show the diff: typed operations with `+`/`−`, each with rationale and evidence chips. Show the **Checks** box: "Every issue exists, every citation resolves, capacity holds", "Respects …", the override warning if any, and **Expected slips X → Y**. Then **Forecast impact** tab: per-epic before/after bars and delta in points.

**Narration:** "The result is a deal you review like a pull request: typed changes to Jira, each with a reason and its evidence. Parley checks it before you do — citations resolve, capacity holds, recorded decisions are respected — and the forecast scores the deal against the status quo."

### 2:55–3:20 — Approve and apply

**On screen:** Click **Approve and apply N changes**. Show "Applied. The changes are in Jira." Switch to the Jira board / affected issues to show the change is real. Return to Parley; note the deal is logged (Decisions tab shows the approved deal as a decision).

**Narration:** "Nothing changes in Jira until a person approves it. One click applies the changes as *you*, with your permissions, and the deal itself becomes a recorded decision with its evidence."

### 3:20–3:45 — Summit Chair in Rovo (Best Agents bonus)

**On screen:** Rovo chat with **Summit Chair**. Ask: **"Explain last night's deal"** (or "Why is this issue like this?"). Show the answer naming decisions by title with evidence links and the Parley link for approval. Optionally show the five actions / conversation starters.

**Narration:** "The Summit Chair agent is the front door. It explains the deal, answers why an issue is the way it is, and checks whether a proposed change would reverse a decision — using five reusable Rovo actions. It is read-only: it never changes Jira and always sends you to Parley to approve."

### 3:45–4:15 — What if? + forecast credibility, stated honestly

**On screen:** **Forecast** tab (timeline of epics, slip risk, conflicts). In the **What if?** box: pick the highest-risk epic, drag **Due date** later or raise **Team pace** (or check **Ignore blockers**) — show the bars shifting and slip risk going `91% → 20%`, with expected slips dropping in the result line. Reset. Scroll to the **How far should you trust this forecast?** panel: 21 of 21 at ≥30%, hit rate 59.7%, Brier 0.312, base rate 62.9%, and the calibration table.

**Narration:** "The Time Machine is not a magic eight ball, and we don't present it as one. Move a lever — push the date, de-scope, add pace, or drop a blocker — and the same two thousand futures re-run, live. And we show its accuracy honestly: on real Apache Kafka history it called 59.7% of releases, still below the base rate, so we don't headline that number. What it does reliably is raise an alarm: every release it scored at 30% or higher risk slipped. That's why it scores deals, not replaces judgment."

### 4:15–4:30 — Close

**On screen:** Title card: **Parley — memory, judgment, foresight for Jira. Runs on Atlassian Forge. Install link on Devpost.**

**Narration:** "Parley: memory of why, judgment for what's next, foresight on what it costs. One Forge app, running entirely on Atlassian. Install link and instructions are on Devpost."

## Editing notes

- Cut dead waits; keep turns real. If the summit takes 60–90 s, speed up only the idle gaps and label it.
- Zoom/callout the reversal banner, a citation chip, the Checks box, and the expected-slips delta — these are the proof beats.
- No stock music with copyright. Silence or a royalty-free bed at low volume.
- Upload to YouTube as **public** (not unlisted), title it "Parley — demo (Codegeist 2026)", and put the link in the Devpost form and README submission field.
