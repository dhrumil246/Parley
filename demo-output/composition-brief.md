# Hyperframes Composition Brief: Parley demo video

## Objective
Create the complete submission demo video for Parley (a Forge app for Jira, Codegeist 2026): the full arc from the problem to the three faculties working end to end, plus the two bonus surfaces (Rovo Summit Chair agent + Teamwork Graph).

## Output
- Composition directory: `demo-output/composition/`
- Rendered video: `demo-output/demo.mp4`
- Poster: `demo-output/demo.jpg` (baked as frame 0)
- Format: landscape — 1920x1080, 30 fps
- Duration: 3:43 (under the 5:00 Devpost limit)

## Source Material
- Script: `docs/video-script.md`
- Product copy and UI: `static/app/src/{App,WhyPanel,Decisions,Review,Forecast,ui}.tsx`, `static/app/src/styles.css`
- Demo data: `static/app/mock/bridge.ts`, `scripts/seedPlan.ts`, `static/app/public/backtest.json`
- Agent + actions: `manifest.yml` (`rovo:agent` Summit Chair, five `rovo:action` tools)
- Narration script: `demo-output/narration.json` (52 caption-aligned chunks, Kokoro `af_heart`)

## Creative Direction
- Tone: `polished` — quiet developer-tool demo, "a code review for decisions".
- One continuous dark Atlassian workspace; every scene shows the product doing the thing with verbatim copy.
- Captions: 42px, bottom band, one line per narration chunk, synced to the voiceover clip.
- Visual identity: ground `#161a1d`, surfaces `#1d2125`/`#22272b`, border `#39424a`/`#2c3338`, text `#dee4ea`, subtle `#9fadbc`, accent `#579dff`, ok `#4bce97`, warn `#f5cd47`, danger `#f87168`. Inter + JetBrains Mono.

## Storyboard
Scene summary (see `demo-output/demo-plan.md` for exact timings):
1. `s01-problem` — 29.2s — title, problem statement, incident + ADR-007, six months later, Parley pillars
2. `s02-reversal` — 23.7s — Jira issue PAY-142 + Why panel reversal banner, decision record, evidence chip, override with a reason
3. `s03-graph` — 19.3s — Teamwork Graph related work, decisions on related work, people, permission scoping
4. `s04-summit` — 36.1s — Run summit, turns stream, citations, hard constraint, deal Needs review
5. `s05-deal` — 21.4s — Checks, typed diff, Forecast impact
6. `s06-approve` — 15.8s — Approve and apply → Jira board → recorded decision
7. `s07-rovo` — 21.8s — Summit Chair chat answer, 5 actions, read-only, link to Parley
8. `s08-forecast` — 39.8s — What if? lever re-simulates, backtest stats + calibration table
9. `s09-close` — 16.0s — Parley lockup, memory / judgment / foresight, Devpost

## Audio
- Voiceover: Kokoro TTS `af_heart`, one WAV per caption chunk on track 3, volume 1.
- Music: `happy-beats-business-moves-vol-1-by-ende-dot-app.mp3` looped to length (`assets/music/bed.mp3`), volume 0.13, 2s fade-out.
- SFX: Kenney CC0 interface/impact cues on clicks, reveals and the apply bell (tracks 11/12, volume 0.35–0.6).
- Post: loudness-normalized to −16 LUFS / −1.5 dBTP (ffmpeg loudnorm), same as the brag cut.
