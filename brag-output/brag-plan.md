# Brag Plan: Parley

## What is this app?
Parley is a Forge app for Jira that remembers *why* a team decided something, flags new work that reverses a recorded decision, has one AI delegate per team negotiate cross-team plan conflicts into a deal a person approves, and forecasts slip risk with a backtested Monte Carlo "What if?" simulator.

## The angle
**Context is *why*.** Every system of record knows what happened; Parley remembers why — and then uses that context to negotiate the next decision. The film is a quiet developer-tool launch film: one continuous dark Jira/Parley workspace, camera moves between panes, real product copy and real numbers. No abstract motion graphics; the product performs each action.

## Hook (first 2–3 seconds)
A Jira issue, `PAY-142 · Add Redis cache to checkout`, opens. A reversal banner slams in over it: **“This issue may reverse ‘Remove Redis from checkout path’”** — caught automatically from a decision recorded 3 Mar 2026.

## Key moments (the middle)
- **The why** — the decision record opens out of the banner: title, the incident that caused it, what was ruled out, and the evidence chips (Page ADR-007, Issue CORE-12). Over it: "Every system of record knows what happened." → "Parley remembers why."
- **The Summit** — one AI delegate per team negotiates live in the Parley Review tab: Payments position, Platform position (blocked by ADR-007), Chair proposal, Platform counter, Payments accept — every turn with evidence chips. Over it: "One AI delegate per team." → "Every claim cites evidence."
- **The deal, approved** — a pull-request-style diff: + PAY-31 Moved to Platform, − PAY-19 Descoped, + PAY-12 Due date 2027-01-26; checks: "Every issue exists, every citation resolves, capacity holds", "Respects “Remove Redis from checkout path”", "Expected slips 1.9 → 0.7". A cursor clicks **Approve and apply 3 changes** → "Applied. The changes are in Jira."
- **What if + proof** — Forecast tab: drag the What if? due-date lever on PAY-12; slip risk goes 91% → 20% and expected slips 1.9 → 0.7. Camera pans down to the backtest panel: **21 of 21** releases flagged at ≥ 30% risk slipped; hit rate 59.7%, Brier 0.312, base rate 62.9%.

## Outro / punchline
**Parley.** — **Context is *why*.** — "A Forge app for Jira · Runs on Atlassian · Rovo agent inside".

## User flow worth showing
1. **Entry:** an issue proposes something that contradicts a recorded decision → the Why panel flags the reversal with evidence.
2. **Key action:** Review → Run summit → delegates negotiate → review the deal diff and checks → **Approve and apply**.
3. **Result:** Jira updates ("Applied. The changes are in Jira."), and the Forecast tab lets you move a lever and see the same 2,000 futures re-run (91% → 20%), backed by the Kafka backtest.

## Tone
- Preset: `polished`
- Creative direction: quiet developer-tool launch film — a code review for decisions.
- Interpretation: restrained motion, long-tail ease-outs, hard evidence on screen, one highlighted accent word per caption, no jokes, no hype. Confidence through restraint.

## Format: landscape — 1920x1080 (30 fps)
## Duration: 24.9s

## Visual identity (from the project)
- Background: `#161a1d` (Atlassian dark surface-sunken; the app follows Jira's light/dark tokens)
- Surface / raised: `#1d2125` / `#22272b`; border `#2c3338`
- Text: `#dee4ea`; subtle `#9fadbc`
- Accent: `#579dff` (Atlassian dark brand blue)
- Status: ok `#4bce97` on `#1c3329`; warning `#f5cd47` on `#332e1d`; danger `#f87168` on `#42221f`
- Display font: Inter (700/900); body Inter; mono JetBrains Mono for issue keys
- Strongest visual element: the reversal banner ("This issue may reverse …"), the deal checks + diff with Approve, and the What-if before → after risk cell
- Brand asset: `static/app/public/icon.svg` (two speech bubbles) for the end card
- All seeded people/issues are fictional demo data (Priya Natarajan, PAY/CORE/APP, ADR-007); no real personal data.

## Share copy (draft)
Every system of record knows what happened. Parley remembers why — then has AI delegates negotiate the next decision, scores the deal, and waits for your click. Built on Forge for Codegeist 2026.

## Audio direction
- Role: warm bed + sparse professional accents
- Music: `happy-beats-business-moves-vol-12-by-ende-dot-app.mp3` (109.96 BPM, steady and clean), volume 0.34, fade-out 0.5s under the end card
- Music treatment: enter at 0.0; keep steady; let the final bell ring over the fade
- Music cue guidance: bundled preset `cues/happy-beats-business-moves-vol-12-by-ende-dot-app.music-cues.md`. Strong cue locks: 8.74s (Summit scene start), 13.11s (deal review start), 17.47s (Forecast scene start). Beat grid: 0.56, 1.09, 1.64, 2.19, 2.73, 3.27, 3.82, 4.39, 4.91, 5.34, 6.00, 6.56, 7.09, 7.64, 8.19, 8.74, 9.29, 9.83, 10.37, 10.93, 11.46, 12.02, 12.55, 13.11, 13.64, 14.20, 14.73, 15.29, 15.84, 16.38, 16.93, 17.47, 18.02, 18.56, 19.10, 19.66, 20.19, 20.75, 21.28, 21.84, 22.37, 22.93, 23.46, 24.02.
- Audio-reactive treatment: subtle; blue ambient glow behind the workspace breathes with music RMS. No waveform/equalizer visuals.
- SFX posture: sparse; motion-matched; low/medium high-frequency risk files
- Audio-coupled moments: banner slam (impactSoft_medium), card/chip arrivals (drop_*), turn arrivals (drop_*/select), slider drag (switch), approve click (click_003), applied success (impactBell_heavy_000 + chips-collide), backtest reveal (impactSoft_medium), logo bell (impactBell_heavy_003)
- Restraint rule: no sound on every word; no risers; nothing above ~0.7 except the two bells; never more than one SFX at a time.

## Storyboard

### Scene 1 — Reversal — 3.82s (0.00–3.82)
Dark Jira issue view. Issue key `PAY-142`, title "Add Redis cache to checkout" lands (words blur in). At 1.09s the amber reversal banner slams in: "! This issue may reverse “Remove Redis from checkout path”", meta "Decision · 3 Mar 2026 · Active", evidence chip "Page ADR-007". Kicker above the issue card: "A Jira issue opens."
Sequential/interaction: yes — title words land, then banner arrives with evidence chip.
Audio intent: quiet open, one soft weight hit on the banner.
Audio-coupled idea: banner slam on impactSoft_medium at 1.09s; 3–4 key ticks for the title.
Music: clean bed enters at 0.
Transition mood: object becomes the world (banner expands into the decision card) → Scene 2

### Scene 2 — The why — 5.47s (3.82–9.29)
Left column captions: "Every system of record knows what happened." (4.39s, word-by-word blur-in, holds ~2.1s) → "Parley remembers why." (6.56s, "why." in accent blue, holds ~2.1s). Right: decision card (Active pill; "Remove Redis from checkout path"; "Decided 3 Mar 2026 · by Priya Natarajan"; Why: "A Redis eviction storm pushed checkout p99 latency to 9 s for 40 minutes."; Ruled out: "A larger Redis cluster", "Client-side retries only"; Evidence chips: "Page ADR-007", "Issue CORE-12").
Sequential/interaction: yes — card sections and evidence chips arrive one by one at 3.9–4.8s.
Audio intent: soft drop for the card; light pops for chips.
Audio-coupled idea: drop_001 at 3.82; chip drops at 4.6/4.8.
Music: steady.
Transition mood: clean slide → Scene 3

### Scene 3 — The Summit — 4.35s (9.29–13.64)
Parley global page (Review tab active). Topbar: "Parley", tabs Review (2) · Decisions · Forecast · Settings, budget chip "312k tokens left today". Left pane: Summits list, [Run summit] button, one selected row with agenda "PAY-12 Checkout v2 depends on PLAT-4 Rate limiting, which is 91% likely to finish after Jan 12." and pill "Negotiating". Detail pane: title, meta, subtabs Changes · Negotiation 6 (Negotiation active). Five turns arrive 9.1, 9.75, 10.4, 11.05, 11.7 with speaker dots and evidence chips:
- R1 Payments delegate · position: "Checkout v2 (PAY-12) ships Jan 12 for the Q1 pricing launch. We are blocked on PLAT-4 rate limiting; without it we slip." chips PAY-12, PLAT-4
- R1 Platform delegate · position: "PLAT-4 has 14 open issues against our 3 a week. ADR-007 also bars Redis on the checkout path, so the quick cache fix is out." chip Decision · Remove Redis from checkout path
- R2 Chair · proposal: "Move PAY-31 (rate-limit client) to Platform, descope PAY-19 (saved carts) from this release, and push PAY-12 to Jan 26."
- R2 Platform delegate · counter: "We take PAY-31 only if PLAT-9 (eviction audit) moves out. Otherwise our March date breaks." chip PLAT-9
- R2 Payments delegate · accept: "Accepted. Jan 26 still lands before pricing goes live."
Bottom caption band: "One AI delegate per team." (8.9s) → "Every claim cites evidence." (10.93s, "evidence" accent).
Sequential/interaction: yes — turns stream in one by one; live "Delegates are negotiating." note.
Audio intent: soft ticks per turn; bed carries.
Audio-coupled idea: alternating drop_002/drop_003/select_008 at turn starts; caption swap on strong cue 10.93.
Music: steady; 8.74 strong cue lands scene start.
Transition mood: morph (proposal/box becomes deal review) → Scene 4

### Scene 4 — The deal — 4.38s (13.64–18.02)
Same workspace (Review). Deal review box: checks "✓ Every issue exists, every citation resolves, capacity holds", "✓ Respects “Remove Redis from checkout path”", "↓ Expected slips 1.9 → 0.7". Changes diff: "+ PAY-31 — Moved to Platform · Platform owns the limiter code path. · chip PLAT-4", "− PAY-19 — Descoped from this release · Saved carts are not needed for the pricing launch.", "+ PAY-12 — Due date set to 2027-01-26 · Two weeks absorbs the hand-off." Review bar: [Approve and apply 3 changes] [Reject] "Applies as you, with your Jira permissions."
Cursor enters 14.3s, lands on Approve 14.95s, click 15.0s → "Applying…" → 15.5s footer shows "Applied. The changes are in Jira." (green).
Bottom caption: "Nothing changes in Jira without a person approving it." (14.4–17.4s).
Sequential/interaction: yes — checks then diff rows stagger in; cursor click on Approve.
Audio intent: click at 15.0; success bell at 15.5.
Audio-coupled idea: click_003 at 15.0; impactBell_heavy_000 + chips-collide-1 at 15.5.
Music: steady.
Transition mood: blur swap → Scene 5

### Scene 5 — What if + proof — 4.35s (18.02–22.37)
Forecast tab. Header "2 of 3 epics likely to miss their date" + team filter. What if? box: Epic "PAY-12 — Checkout v2"; Due date slider thumb drags from centre to +2 wk (17.9–18.5); De-scope "0 of 6 open"; Team pace "unchanged"; checkbox "Ignore blockers"; Reset appears. At 18.56 result line lands: "Expected slips 1.9 → 0.7 · PAY-12 slip risk 91% → 20% −71 pts"; table row PAY-12 risk cell flips "91% → 20%" and bar shrinks. Caption "Move a lever. Re-run 2,000 futures." (17.6–19.5s).
At 19.3–19.7 camera pans down the page to the backtest panel (19.66): "How far should you trust this forecast?"; muted "Replayed on Apache Kafka release history: 23 minor releases, 7,359 issues, 62 snapshots taken 8, 4 and 2 weeks before each release target."; stats: "When risk was ≥ 30% → 21 of 21 slipped" (hero), "Hit rate 59.7%", "Brier score 0.312", "Base rate 62.9%". Caption "Backtested on real Apache Kafka history." (19.7–21.8s).
Sequential/interaction: yes — slider drag, result pop, camera pan to backtest.
Audio intent: switch tick on drag, pop on result, soft impact on backtest reveal.
Audio-coupled idea: switch_005 at 17.9; drop_002 at 18.56; impactSoft_medium_002 at 19.66.
Music: steady; 17.47 strong cue lands scene start.
Transition mood: soft crossfade to dark → Scene 6

### Scene 6 — Outro — 2.53s (22.37–24.90)
Dark ground with glow. Brand icon (icon.svg) and wordmark **Parley** (Inter 900, 140px) perform in at 22.37 (wipe/fill rise). Tagline "Context is *why*." (56px, "why." accent) at 22.93. Small line "A Forge app for Jira · Runs on Atlassian · Rovo agent inside" at 23.3. Hold to 24.2.
Sequential/interaction: none — mark performs in, then holds.
Audio intent: one deep bell; music fades under.
Audio-coupled idea: impactBell_heavy_003 at 22.37; music fade-out 0.5s from 23.7.
Music: fade out.
Transition mood: end.

**Music mood for this video:** clean, steady, professional confidence
**Audio summary:** a steady corporate-clean bed with sparse motion-matched UI ticks, two soft reveal hits, one approve click and two bells (applied + wordmark).
