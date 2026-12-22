# Parley demo video (Codegeist 2026 submission cut)

- `demo.mp4` — 3:43, 1920x1080, 30 fps, H.264 + AAC, loudness-normalized, poster baked as frame 0.
- `demo.jpg` — poster / YouTube thumbnail.
- `youtube-description.txt` — paste into the YouTube description (includes chapters).
- `demo-plan.md` — scene-by-scene storyboard, timings and narration script.
- `composition-brief.md` — creative brief handed to Hyperframes.
- `composition/` — Hyperframes project (scenes in `compositions/`, voice in `assets/voice/`, bed in `assets/music/bed.mp3`).
- `narration.json`, `narration-durations.json`, `timing.json` — narration script, measured clip durations, computed scene/chunk timing.
- `build.mjs` — computes timing from the measured narration clips, injects `T` maps into scenes and regenerates `composition/index.html`.

## Rebuild

```bash
# 1. (optional) re-synthesize narration — needs kokoro-onnx + soundfile
#    model: ~/.cache/hyperframes/tts/models/kokoro-v1.0.onnx, voices: ~/.cache/hyperframes/tts/voices/voices-v1.0.bin
# 2. recompute timing + index.html
node build.mjs
# 3. gate
cd composition && node ~/.claude/skills/hyperframes/scripts/plugin-cli.mjs check
# 4. render
node ~/.claude/skills/hyperframes/scripts/plugin-cli.mjs render --output ../demo.mp4
```

Editing copy or a beat only needs a scene edit in `composition/compositions/*.html` (each scene's `const T` holds scene-local start times per narration chunk; `T.dur` is the scene length).
