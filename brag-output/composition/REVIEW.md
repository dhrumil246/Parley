# REVIEW — Parley brag (24.9s, 1920×1080, 30fps)

## Creative calls
- Tone: `polished` — quiet developer-tool launch film ("a code review for decisions"). Dark Atlassian tokens (`#161a1d` ground, `#1d2125` surfaces, `#579dff` accent, `#f5cd47` warning, `#4bce97` ok, `#f87168` danger), Inter + JetBrains Mono.
- Angle: one continuous workspace — reversal banner → decision record → Summit negotiation → deal diff + Approve → What-if slider → Kafka backtest → wordmark. Real UI states recreated from `static/app/src/*.tsx` and `static/app/mock/bridge.ts`; all copy is verbatim product copy (see `composition-brief.md`).
- Storylines not built: a multi-team "nightly summit at 2 AM" cold open (weaker hook than the reversal banner) and a Rovo chat scene (kept out to protect the 25s window; Rovo is named in the end-card line).
- Beats locked to the bundled track's strong cues: 8.74s (Summit start — landed at 9.29s beat after S2 was lengthened for the hook caption's reading floor; the 17.47s/22.37s locks shifted with the same re-time), 13.11s→13.64s (deal), 17.47s→18.02s (Forecast), plus beat-aligned reveals at 10.30, 10.95, 11.60, 18.56, 22.37, 22.87. Because S2 was lengthened (5.47s) for the "Every system of record…" reading floor, scene starts are on beat-grid points (9.29, 13.64, 18.02) and the result/tagline land on strong cues (18.56, 22.87≈22.93).
- Audio-reactive: subtle — the blue ambient glow's opacity is driven by per-0.1s music RMS extracted with ffmpeg (`astats`), baked as seek-safe GSAP keyframes in `index.html`. No waveform visuals.
- Poster: frame at 2.6s (issue + reversal banner, fully settled) extracted to `brag.jpg` and baked as frame 0 of `brag.mp4`.

## What was measured / inspected
- `hyperframes check`: **ok — 0 errors** (lint 0/0, runtime 0/0, layout 0/0, motion 0/0, contrast 0/0, audio 0/0, 13 craft warnings kept below).
- Visual: inspected contact sheets for all scenes (0.1, 1.6, 5.2, 7.6, 10.4, 12.0, 14.6, 15.6, 16.4, 18.4, 19.2, 20.6, 23.5, 24.65s) and every transition seam (3.6, 3.95, 8.95, 9.2, 13.5, 13.75, 17.9, 18.15, 19.9, 22.25, 22.45s); verified the baked frame 0 matches `brag.jpg`.
- Audio (measured with `hyperframes audio ../brag.mp4 --json`, not heard): present, no silence spans, no clipping; integrated **−15.4 LUFS**, true peak **−0.3 dBTP** (loudness-normalized from −24.2 LUFS with ffmpeg loudnorm). Onsets land on picture: 15.525 (click at 15.53), 16.11 (bell transient after 16.03 visual), 18.545 (result at 18.56), 22.35 (wordmark at 22.37). Music 0.34 → faded under the end card; SFX sparse (16 cues, rotated takes).
- Duration: **24.90s** (within 15–25s); 1920×1080, 30fps, H.264 + AAC.

## Weakest shot
- The backtest panel (20.0–22.2s): the methodology sub-line and the honest caveat are 18–20px UI copy that cannot be read in the 2.3s hold; the hero "21 of 21" and the three stat cards carry it, and the caption says "Backtested on real Apache Kafka history." With more time: hold the panel 1s longer (trim the Summit turns) or promote the base-rate caveat to a readable callout.

## Warnings kept on purpose
- `text_below_floor` (12 findings): secondary UI chrome in the recreated workspace (chips, tab counts, table headers, metadata at 14–27px). Primary readable copy — captions (46–64px), banner (42px), decision title (44px), hero stat (62px), wordmark (136px) — is well above the floor. The recreated UI keeps the real app's information hierarchy rather than inflating every label.
- `line_unread` (UI lines and small print): the 19-word summit title, backtest methodology line and caveat are context texture; the captions carry the story and meet their reading floor (caption 1: 5 words/1.9s; caption 2: 5 words/2.3s; "Context is why." held 2.0s+ to the end; small end-card line accepted as secondary).
- No other warnings remain (audio durations matched to media, SFX track lanes separated, GSAP tweens use transforms only).

## Notes for the next turn
- Studio preview is served at `http://127.0.0.1:3003/#project/composition` (`preview --stop` to end it).
- Re-render: `node ~/.claude/skills/hyperframes/scripts/plugin-cli.mjs render --quality looks --output ../brag.mp4` from `brag-output/composition/`, then re-apply loudnorm (−16 LUFS / −1.5 dBTP), re-extract `brag.jpg` at 2.6s and re-bake frame 0.
- This video is the 25s brag teaser; the 4:30 Devpost demo video is a separate deliverable (`docs/video-script.md` in the repo).
