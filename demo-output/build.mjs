// Computes scene + voiceover timing from measured narration durations and writes:
//   - timing.json
//   - T maps injected into composition/compositions/*.html
//   - composition/index.html (scene hosts + voice + music + sfx)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const COMP = join(ROOT, 'composition');
const narration = JSON.parse(readFileSync(join(ROOT, 'narration.json'), 'utf8'));
const durations = JSON.parse(readFileSync(join(ROOT, 'narration-durations.json'), 'utf8'));

const SCENE_FILES = {
  s01: 's01-problem.html', s02: 's02-reversal.html', s03: 's03-graph.html', s04: 's04-summit.html',
  s05: 's05-deal.html', s06: 's06-approve.html', s07: 's07-rovo.html', s08: 's08-forecast.html', s09: 's09-close.html',
};
// lead: silence before first chunk; gap: pause between chunks; tail: hold after last chunk;
// hold: extra pause inserted after a specific chunk; sfx: [chunkId, offset, file, volume]
const CFG = {
  s01: { lead: 2.8, gap: 0.3, tail: 2.0, hold: { 's01-3': 0.8, 's01-4': 0.8 } },
  s02: { lead: 1.2, gap: 0.3, tail: 2.2, hold: { 's02-2': 0.6, 's02-6': 0.8 } },
  s03: { lead: 1.2, gap: 0.3, tail: 2.0, hold: { 's03-4': 0.6 } },
  s04: { lead: 1.6, gap: 0.35, tail: 2.6, hold: { 's04-2': 0.5, 's04-4': 0.8, 's04-6': 1.4, 's04-8': 1.0 } },
  s05: { lead: 1.2, gap: 0.3, tail: 2.2, hold: { 's05-2': 0.6, 's05-4': 0.6, 's05-5': 0.8 } },
  s06: { lead: 1.2, gap: 0.35, tail: 2.2, hold: { 's06-1': 0.5, 's06-2': 1.0, 's06-3': 0.8 } },
  s07: { lead: 1.2, gap: 0.3, tail: 2.2, hold: { 's07-2': 0.6, 's07-6': 0.8 } },
  s08: { lead: 1.4, gap: 0.35, tail: 2.4, hold: { 's08-1': 0.5, 's08-2': 0.5, 's08-3': 1.2, 's08-5': 0.5, 's08-8': 1.0, 's08-9': 0.8 } },
  s09: { lead: 1.6, gap: 0.35, tail: 3.5 },
};

const timing = { scenes: [], chunks: {} };
let cursor = 0;
for (const scene of narration.scenes) {
  const cfg = CFG[scene.id];
  let t = cfg.lead;
  const T = { dur: 0, d: {} };
  scene.chunks.forEach((text, i) => {
    const id = `${scene.id}-${i + 1}`;
    const dur = durations[id];
    if (dur == null) throw new Error(`missing duration for ${id}`);
    T[id] = +t.toFixed(3);
    T.d[id] = dur;
    timing.chunks[id] = { global: +(cursor + t).toFixed(3), dur, text, scene: scene.id };
    t += dur + cfg.gap + (cfg.hold?.[id] ?? 0);
  });
  // t currently includes the final gap; scene duration = last chunk end + tail
  const lastId = `${scene.id}-${scene.chunks.length}`;
  const sceneDur = +(T[lastId] + T.d[lastId] + cfg.tail).toFixed(3);
  T.dur = sceneDur;
  timing.scenes.push({ id: scene.id, name: scene.name, start: +cursor.toFixed(3), dur: sceneDur });
  // inject T map into scene file
  const file = join(COMP, 'compositions', SCENE_FILES[scene.id]);
  let html = readFileSync(file, 'utf8');
  const injected = `/*T-START*/${JSON.stringify(T)}/*T-END*/`;
  if (!/\/\*T-START\*\/[\s\S]*?\/\*T-END\*\//.test(html)) throw new Error(`no T markers in ${file}`);
  html = html.replace(/\/\*T-START\*\/[\s\S]*?\/\*T-END\*\//, injected);
  writeFileSync(file, html);
  cursor += sceneDur;
}
const total = +cursor.toFixed(3);
timing.total = total;
writeFileSync(join(ROOT, 'timing.json'), JSON.stringify(timing, null, 2));

// --- index.html
const g = timing.chunks;
const at = (id, off = 0) => +(g[id].global + off).toFixed(3);
const scenesHtml = timing.scenes.map((s) =>
  `      <div id="${s.id}" data-composition-id="${s.id}" data-composition-src="compositions/${SCENE_FILES[s.id]}" data-start="${s.start}" data-duration="${s.dur}" data-track-index="1" data-track-kind="graphics"></div>`
).join('\n');
const voiceHtml = Object.entries(timing.chunks).map(([id, c]) =>
  `      <audio id="vo-${id}" data-start="${c.global}" data-duration="${c.dur}" data-track-index="3" data-volume="1" src="assets/voice/${id}.wav"></audio>`
).join('\n');
// SFX: [time, file, volume, track]
const sfx = [
  [0.08, 'impact/impactSoft_medium_001.ogg', 0.5, 11],
  [at('s01-5'), 'interface/drop_001.ogg', 0.4, 11],
  [at('s01-6'), 'interface/drop_002.ogg', 0.4, 12],
  [at('s01-7'), 'interface/drop_003.ogg', 0.4, 11],
  [at('s02-2'), 'impact/impactSoft_medium_002.ogg', 0.55, 11],
  [at('s02-4', 0.55), 'interface/click_003.ogg', 0.55, 11],
  [at('s02-6', 1.42), 'interface/drop_002.ogg', 0.45, 11],
  [at('s03-2'), 'interface/drop_001.ogg', 0.35, 11],
  [at('s03-4'), 'interface/drop_002.ogg', 0.35, 12],
  [at('s04-2', 0.9), 'interface/click_003.ogg', 0.55, 11],
  [at('s04-3', 0.15), 'interface/drop_001.ogg', 0.4, 11],
  [at('s04-4'), 'interface/drop_002.ogg', 0.4, 12],
  [at('s04-5'), 'interface/drop_003.ogg', 0.4, 11],
  [at('s04-6'), 'interface/drop_001.ogg', 0.4, 12],
  [at('s04-6', 1.35), 'interface/drop_002.ogg', 0.4, 11],
  [at('s05-2'), 'interface/drop_001.ogg', 0.35, 11],
  [at('s05-5', 0.15), 'interface/click_003.ogg', 0.5, 11],
  [at('s06-2', 0.1), 'interface/click_003.ogg', 0.6, 11],
  [at('s06-2', 0.85), 'impact/impactBell_heavy_000.ogg', 0.42, 11],
  [at('s07-2', 0.35), 'interface/drop_001.ogg', 0.35, 11],
  [at('s08-2', 0.35), 'interface/switch_005.ogg', 0.35, 11],
  [at('s08-3', -0.1), 'interface/drop_002.ogg', 0.45, 12],
  [at('s08-4'), 'interface/drop_001.ogg', 0.35, 11],
  [at('s09-1'), 'impact/impactBell_heavy_003.ogg', 0.42, 11],
];
const sfxDur = (f) => {
  try {
    return +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', join(COMP, 'assets/sfx', f)]).toString().trim();
  } catch { return 0.4; }
};
const sfxHtml = sfx.map(([t, f, v, track], i) => {
  const d = Math.max(0.05, +(sfxDur(f)).toFixed(3));
  const name = f.split('/')[1].replace('.ogg', '');
  return `      <audio id="sfx-${i}-${name}" data-start="${t.toFixed(3)}" data-duration="${d}" data-track-index="${track}" data-volume="${v}" src="assets/sfx/${f}"></audio>`;
}).join('\n');

const musicVol = 0.13;
const html = `<!doctype html>
<html lang="en" data-composition-variables='[{"id":"tagline","type":"string","label":"Tagline","default":"Context is why."}]'>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      :root {
        --ground: #161a1d;
        --accent: #579dff;
        --font-display: "Inter", sans-serif;
      }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: var(--ground); }
      #root { position: relative; width: 1920px; height: 1080px; overflow: hidden; font-family: var(--font-display); background: var(--ground); }
      #bg-ground { position: absolute; inset: 0; z-index: 0; background: var(--ground); }
      #bg-glow {
        position: absolute; inset: 0; z-index: 1; opacity: 0.5; pointer-events: none;
        background:
          radial-gradient(1100px 640px at 20% 4%, rgba(87, 157, 255, 0.2), rgba(87, 157, 255, 0) 62%),
          radial-gradient(900px 620px at 88% 104%, rgba(87, 157, 255, 0.12), rgba(87, 157, 255, 0) 60%);
      }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="1920" data-height="1080" data-fps="30">
      <div id="bg-ground"></div>
      <div id="bg-glow"></div>

${scenesHtml}

      <audio id="bg-music" data-start="0" data-duration="${total}" data-track-index="10" data-volume="${musicVol}" data-fade-out="2" src="assets/music/bed.mp3"></audio>

${voiceHtml}

${sfxHtml}
    </div>
    <script>
      const tl = gsap.timeline({ paused: true });
      tl.to("#bg-glow", { opacity: 0.62, duration: 3.2, ease: "sine.inOut", yoyo: true, repeat: ${Math.ceil(total / 6.4)} }, 0);
      window.__timelines["main"] = tl;
      tl.seek(0);
    </script>
  </body>
</html>
`;
writeFileSync(join(COMP, 'index.html'), html);
const mm = Math.floor(total / 60), ss = (total % 60).toFixed(1).padStart(4, '0');
console.log(`total ${total}s (${mm}:${ss}), ${timing.scenes.length} scenes, ${Object.keys(timing.chunks).length} voice chunks`);
for (const s of timing.scenes) console.log(`  ${s.id} ${s.start.toFixed(1)}–${(s.start + s.dur).toFixed(1)} (${s.dur}s) ${s.name}`);
