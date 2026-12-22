# Hyperframes Composition Brief: Parley

## Objective
Create a short launch-style brag video for Parley (a Forge app for Jira).

## Output
- Composition directory: `brag-output/composition/`
- Rendered video: `brag-output/brag.mp4`
- Format: landscape — 1920x1080, 30 fps
- Duration: 24.9 seconds

## Source Material
- Project root: `/Users/dhrumilamin/Projects/parley`
- Primary files read: `README.md`, `PRODUCT.md`, `DESIGN.md`, `static/app/src/styles.css`, `static/app/src/Forecast.tsx`, `static/app/src/Review.tsx`, `static/app/src/Decisions.tsx`, `static/app/src/WhyPanel.tsx`, `static/app/src/Settings.tsx`, `static/app/mock/bridge.ts`, `scripts/seedPlan.ts`, `static/app/public/backtest.json`, `static/app/public/icon.svg`
- Product name: Parley
- Tagline / strongest claim: "Context is *why*." / "Every system of record knows what happened. Parley is the record of why."
- Key UI or visual moment to recreate: the Why panel reversal banner; the decision record; the Summit negotiation log; the deal review box with checks, diff and Approve; the Forecast What-if panel and backtest panel.
- Copy that must appear verbatim (from the product):
  - "This issue may reverse “Remove Redis from checkout path”"
  - "Remove Redis from checkout path"
  - "A larger Redis cluster" / "Client-side retries only"
  - "Every issue exists, every citation resolves, capacity holds"
  - "Respects “Remove Redis from checkout path”"
  - "Expected slips 1.9 → 0.7"
  - "Approve and apply 3 changes"
  - "Applied. The changes are in Jira."
  - Negotiation turns from `static/app/mock/bridge.ts` (Payments delegate, Platform delegate, Chair, counter, accept)
  - "Move a lever and re-run the 2,000 futures with the same random draws."
  - "How far should you trust this forecast?" / "When risk was ≥ 30%" / "21 of 21 slipped" / "Hit rate (called slip at ≥ 50%) 59.7%" / "Brier score 0.312" / "Base rate (always guessing “slip”) 62.9%"
  - "Parley" / "Context is why." / "A Forge app for Jira · Runs on Atlassian · Rovo agent inside"

## Creative Direction
- Tone preset: polished
- Creative direction: quiet developer-tool launch film — a code review for decisions.
- Interpretation: restrained motion, long-tail ease-outs, real product copy, one accent word per caption, no jokes, no hype.
- Angle: one continuous dark Atlassian workspace; the product performs every action (banner, negotiation stream, deal diff, approve, what-if slider, backtest numbers).
- Hook: issue PAY-142 "Add Redis cache to checkout" opens, reversal banner slams in at 1.09s.
- Outro / punchline: Parley. Context is why. A Forge app for Jira · Runs on Atlassian · Rovo agent inside.
- Avoid:
  - Generic SaaS language
  - Abstract filler visuals
  - Unrelated visual redesign
  - Light-theme Jira screenshots; this film uses Atlassian dark tokens (the app follows Jira light/dark)

## Visual Identity
- Background: `#161a1d` (Atlassian dark surface-sunken)
- Surfaces: `#1d2125` / `#22272b`; border `#2c3338` / `#39424a`
- Text: `#dee4ea`; subtle `#9fadbc`; subtlest `#8c9aab`
- Accent: `#579dff`
- Status: ok `#4bce97` on `#1c3329`; warn `#f5cd47` on `#332e1d`; danger `#f87168` on `#42221f`; info `#579dff` on `#1c2b41`
- Display font: Inter (bundled; 700/900); Body: Inter (400/700); Mono: JetBrains Mono (bundled) for issue keys
- Visual references from the project: styles.css tokens, WhyPanel reversal banner, DecisionEntry facts, Review.tsx checks/diff/review bar, Forecast.tsx what-if box + timeline rows + backtest stats, `icon.svg` brand mark, `mock/bridge.ts` demo data (fictional).

## Storyboard
Use `brag-output/brag-plan.md` as the creative contract.

Scene summary:
1. Reversal — 3.82s (0.00–3.82) — issue PAY-142 "Add Redis cache to checkout"; banner slams in at 1.09s.
2. The why — 5.47s (3.82–9.29) — decision card + captions "Every system of record knows what happened." (4.39) → "Parley remembers why." (6.56).
3. The Summit — 4.35s (9.29–13.64) — Review workspace; turns stream 9.1–11.7; captions "One AI delegate per team." (8.9) → "Every claim cites evidence." (10.93).
4. The deal — 4.38s (13.64–18.02) — checks + diff; cursor clicks Approve at 15.0; "Applied. The changes are in Jira." at 15.5; caption from 14.4.
5. What if + proof — 4.35s (18.02–22.37) — slider drag 17.9–18.5; result at 18.56; pan to backtest 19.3–19.7; "21 of 21" at 19.66.
6. Outro — 2.53s (22.37–24.90) — Parley mark 22.37; "Context is why." 22.93; small line 23.3.

## Audio
- Audio role: warm bed + sparse professional accents
- Audio arc: steady clean bed; soft hits on banner and reveals; click + bell on approve; bell on wordmark; fade under end card.
- Music: `assets/music/happy-beats-business-moves-vol-12-by-ende-dot-app.mp3` (volume 0.34, fade out 0.5s from 23.7)
- Music treatment: steady bed from 0; fades under final card.
- Music cue guidance: bundled preset `happy-beats-business-moves-vol-12-by-ende-dot-app.music-cues.md`; strong cue locks at 8.74, 13.11, 17.47; beat grid as listed in the plan (0.545s spacing); beat-aligned captions/result at 10.93, 18.56, 22.37, 22.93.
- Audio-reactive treatment: subtle; blue ambient glow behind the workspace breathes with music RMS. No waveform/equalizer visuals. If extraction is unavailable in this environment, document it and skip.
- Audio-coupled moments:
  - Scene 1 banner — impactSoft_medium_001 at 1.09
  - Scene 2 card/chips — drop_001 at 3.82, drops at 4.6/4.8
  - Scene 3 turns — drop_002/drop_003/select_008 at 9.1, 9.75, 10.4, 11.05, 11.7
  - Scene 4 approve — click_003 at 15.0; impactBell_heavy_000 + chips-collide-1 at 15.5
  - Scene 5 slider/result/backtest — switch_005 at 17.9; drop_002 at 18.56; impactSoft_medium_002 at 19.66
  - Scene 6 wordmark — impactBell_heavy_003 at 22.37
- SFX selection guidance: low/medium high-frequency risk files; rotate takes; one SFX at a time; SFX sit 3–6 dB over the bed.
- SFX analysis guidance: `brag/assets/sfx/sfx-analysis.md` (Kenney CC0).
- Exact SFX choice: Hyperframes chooses final filenames/timestamps/volumes from the copied set.
- Audio files: copy chosen music and SFX into `brag-output/composition/assets/`.

## Hyperframes Instructions
Load and follow the Hyperframes domain conventions (composition contract + `data-*` timing, motion, keyframes, CLI check/render). /brag is its own workflow: do not enter the `hyperframes` entry-point intent interview.

Requirements:
- Show at least one real UI, copy, or visual element from the source project (this film recreates the real UI states from source).
- Keep all text readable in the final render; captions hold their reading floor.
- Keep the video within 15-25 seconds (24.9s).
- Include the music/SFX layer.
- Major reveals land on strong cues 8.74, 13.11, 17.47 (±0.15s); smaller events snap to nearby beats (±0.10s).
- Run `hyperframes check` before render — brag's single gate.
- Keep creation and rendering local.
