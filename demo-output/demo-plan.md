# Parley — demo video plan (submission cut)

Target: under 5:00 (Devpost hard limit). Delivered length: **3:42.99** (1920x1080, 30 fps, H.264 + AAC).

Source: `docs/video-script.md` shot list. Built as a Hyperframes composition (`composition/`) that recreates the real Parley / Jira / Rovo UI from `static/app/src/*.tsx` and `static/app/mock/bridge.ts`, with verbatim product copy and real backtest numbers from `static/app/public/backtest.json`.

Narration: Kokoro TTS (`af_heart`), one clip per caption line (`assets/voice/*.wav`); music bed ducked under voice; SFX on clicks, reveals and applies. Captions are burned in, synced to each narration clip.

## Scenes

### s01 — The problem (0:00.00–0:29.21, 29.214s)
- `s01-1` @ 0:02.80 (2.325s) — Every system of record knows what happened.
- `s01-2` @ 0:05.42 (1.579s) — Almost none remember why.
- `s01-3` @ 0:07.30 (4.501s) — A team removes Redis after an outage, writes the ADR, ships the fix —
- `s01-4` @ 0:12.90 (3.179s) — and six months later, someone reopens the same idea.
- `s01-5` @ 0:17.18 (4.032s) — Parley is a Jira app that remembers why a team decided something,
- `s01-6` @ 0:21.52 (3.243s) — has AI delegates negotiate cross-team conflicts,
- `s01-7` @ 0:25.06 (2.155s) — and forecasts the slip risk of each deal.

### s02 — Reversal caught (0:29.21–0:52.91, 23.696s)
- `s02-1` @ 0:30.41 (2.261s) — A developer proposes re-adding Redis.
- `s02-2` @ 0:32.98 (4.288s) — Parley detects it against the recorded decision, and the issue panel says so —
- `s02-3` @ 0:38.16 (3.52s) — with the rationale, the alternatives the team already rejected,
- `s02-4` @ 0:41.98 (1.429s) — and links to the evidence.
- `s02-5` @ 0:43.71 (2.517s) — Two honest choices: reconsider the issue,
- `s02-6` @ 0:46.53 (4.181s) — or override with a reason, which records a linked superseding decision.

### s03 — Teamwork Graph (0:52.91–1:12.18, 19.272s)
- `s03-1` @ 0:54.11 (4.011s) — And because context lives in the work around an issue, not just the issue,
- `s03-2` @ 0:58.42 (3.605s) — the panel reads Teamwork Graph: the blockers and related work,
- `s03-3` @ 1:02.33 (1.792s) — the decisions recorded on them,
- `s03-4` @ 1:04.42 (3.051s) — and the people behind the page that recorded the decision —
- `s03-5` @ 1:08.37 (1.813s) — scoped to what the viewer can open.

### s04 — The Summit (1:12.18–1:48.24, 36.061s)
- `s04-1` @ 1:13.78 (1.963s) — Now the other half of coordination.
- `s04-2` @ 1:16.09 (4.8s) — Teams depend on each other, plans collide, and the fix is usually another meeting.
- `s04-3` @ 1:21.75 (2.048s) — A summit gives each team a delegate.
- `s04-4` @ 1:24.14 (3.819s) — It finds cross-team conflicts from the forecast and dependency links,
- `s04-5` @ 1:29.11 (4.395s) — and the delegates negotiate: positions, a proposal from a neutral Chair,
- `s04-6` @ 1:33.86 (1.6s) — counters, until they agree.
- `s04-7` @ 1:37.21 (2.987s) — Every claim cites an issue, a page, or a decision —
- `s04-8` @ 1:40.54 (5.099s) — and active decisions are hard constraints, so no delegate can quietly reverse one.

### s05 — Review the deal (1:48.24–2:09.64, 21.395s)
- `s05-1` @ 1:49.44 (2.923s) — The result is a deal you review like a pull request:
- `s05-2` @ 1:52.67 (3.563s) — typed changes to Jira, each with a reason and its evidence.
- `s05-3` @ 1:57.13 (4.139s) — Parley checks it before you do — citations resolve, capacity holds,
- `s05-4` @ 2:01.57 (1.941s) — recorded decisions are respected —
- `s05-5` @ 2:04.41 (3.029s) — and the forecast scores the deal against the status quo.

### s06 — Approve and apply (2:09.64–2:25.39, 15.755s)
- `s06-1` @ 2:10.84 (3.243s) — Nothing changes in Jira until a person approves it.
- `s06-2` @ 2:14.93 (3.264s) — One click applies the changes as you, with your permissions,
- `s06-3` @ 2:19.54 (3.648s) — and the deal itself becomes a recorded decision with its evidence.

### s07 — Summit Chair in Rovo (2:25.39–2:47.15, 21.756s)
- `s07-1` @ 2:26.59 (2.24s) — The Summit Chair agent is the front door.
- `s07-2` @ 2:29.13 (3.627s) — It explains the deal, answers why an issue is the way it is,
- `s07-3` @ 2:33.66 (3.179s) — and checks whether a proposed change would reverse a decision —
- `s07-4` @ 2:37.14 (2.389s) — using five reusable Rovo actions.
- `s07-5` @ 2:39.83 (2.645s) — It is read-only: it never changes Jira,
- `s07-6` @ 2:42.77 (2.176s) — and always sends you to Parley to approve.

### s08 — What if and backtest (2:47.15–3:27.00, 39.846s)
- `s08-1` @ 2:48.55 (4.032s) — The Time Machine is not a magic eight ball, and we don't present it as one.
- `s08-2` @ 2:53.43 (3.776s) — Move a lever — push the date, de-scope, add pace, or drop a blocker —
- `s08-3` @ 2:58.06 (2.923s) — and the same two thousand futures re-run, live.
- `s08-4` @ 3:02.53 (1.877s) — And we show its accuracy honestly:
- `s08-5` @ 3:04.76 (5.077s) — on real Apache Kafka history, it called 59.7% of releases,
- `s08-6` @ 3:10.68 (3.029s) — still below the base rate, so we don't headline that number.
- `s08-7` @ 3:14.06 (2.432s) — What it does reliably is raise an alarm:
- `s08-8` @ 3:16.84 (3.456s) — every release it scored at 30% or higher risk slipped.
- `s08-9` @ 3:21.65 (2.944s) — That's why it scores deals, not replaces judgment.

### s09 — Close (3:27.00–3:42.99, 15.998s)
- `s09-1` @ 3:28.59 (4.736s) — Parley: memory of why, judgment for what's next, and foresight on what it costs.
- `s09-2` @ 3:33.68 (2.859s) — One Forge app, running entirely on Atlassian.
- `s09-3` @ 3:36.89 (2.603s) — Install link and instructions are on Devpost.

## Visual beats per scene

- **s01 The problem** — title bumper (icon + Parley + Context is why.) → 'Every system of record knows what happened' → incident CORE-3 + Confluence page ADR-007 → 'Six months later' issue PAY-142 'Add Redis cache to checkout' → three Parley pillars (Memory, Judgment, Foresight).
- **s02 Reversal caught** — Jira issue PAY-142; Parley 'Why is this like this?' panel; reversal banner 'This issue may reverse “Remove Redis from checkout path”'; decision record expands (Why, Ruled out, Affects, Source, Evidence); cursor clicks the ADR-007 evidence chip (toast: opens in Confluence); two choices; Override with a reason form is typed in and recorded ('Linked superseding decision saved with your reason').
- **s03 Teamwork Graph** — graph view of PAY-142 → parent PAY-12, blocked by PLAT-4 → decision on PLAT-4 → people behind the page (Priya Natarajan owner, Sam Lee contributor); panel 'Related work · 1 with decisions' with 'From Teamwork Graph, showing only what you can open.'
- **s04 The Summit** — Review tab, cursor clicks Run summit; row Starting → Negotiating; Negotiation tab streams 5 turns (Payments position, Platform position citing the decision + 'Active decision · hard constraint', Chair proposal, Platform counter, Payments accepts) plus system note '1 unsupported citation removed from Platform delegate.'; deal becomes Needs review with Changes 3.
- **s05 Review the deal** — Checks box (citations resolve/capacity holds, Respects “Remove Redis from checkout path”, Expected slips 1.9 → 0.7); diff of 3 typed changes with rationale and evidence; Forecast impact tab: PAY-12 91%→18% (−73 pts), PLAT-4 74%→31% (−43), PLAT-2 20%→22% (+2).
- **s06 Approve and apply** — cursor clicks 'Approve and apply 3 changes' → 'Applied. The changes are in Jira.' → Jira PAY board shows PAY-12 due 26 Jan 2027, PAY-19 descoped, PAY-31 moved to Platform → Decisions tab shows the new recorded decision 'Summit deal: Move PAY-31 to team Platform; Descope PAY-19…' with Source 'A summit deal approved in Parley' and evidence.
- **s07 Summit Chair in Rovo** — Rovo chat, Summit Chair agent, 4 conversation starters, 5 actions; user asks 'Explain last night's deal'; answer lists the 3 changes, forecast 1.9 → 0.7 (91% → 18%), cites ADR-007 / PLAT-9, links 'Approve or reject it in Parley →', read-only badge.
- **s08 What if + backtest** — Forecast tab, What if? levers, drag Due date +2 wk → Expected slips 1.9 → 0.7, PAY-12 91% → 20% (−71 pts); pan to 'How far should you trust this forecast?' — 21 of 21 slipped at ≥30%, hit rate 59.7%, Brier 0.312, base rate 62.9%, calibration table with alarm rows highlighted.
- **s09 Close** — Parley lockup, 'Context is why.', Memory / Judgment / Foresight pills, 'A Forge app for Jira · Runs on Atlassian · Rovo agent inside · Teamwork Graph', 'Install link and instructions on Devpost'.

## Honest production notes

- The UI is recreated in HTML from the real component source and mock-bridge data rather than screen-recorded from live Jira, so every take is deterministic and legible at 1080p. Copy and numbers are verbatim from the product.
- One honest simplification: the override form's typed reason ('Load test PAY-150: p99 holds under 50 ms without Redis.') is illustrative — it is a plausible example of the required 20+ character justification, not a recorded take.
