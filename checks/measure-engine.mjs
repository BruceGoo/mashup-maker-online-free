// Measures the mashup engine's beat and key detection against synthetic
// signals with known tempo and key (the same pure functions the browser
// tool runs). One MEASURE line per case; exits 0 only when every case
// lands inside its bounds. Real songs are exercised by verify_live with
// the platform's full-length fixtures; this script pins the detector
// itself so a regression in tempo/key logic fails loudly.
import { execSync } from "node:child_process";

execSync("npx tsc -p checks/tsconfig.detect.json", { stdio: "pipe" });
const { detectBpm, detectKey } = await import(
  new URL("../.cache/detect/detect.js", import.meta.url).href
);

const SR = 44100;

function synthClicks(bpm, seconds, { hats = false } = {}) {
  const n = Math.floor(seconds * SR);
  const out = new Float32Array(n);
  const beat = 60 / bpm;
  for (let t = 0; t < seconds; t += beat) {
    const start = Math.floor(t * SR);
    const len = Math.floor(SR * 0.05);
    for (let i = 0; i < len && start + i < n; i++) {
      const env = Math.exp(-i / (SR * 0.008));
      out[start + i] += Math.sin((2 * Math.PI * 900 * i) / SR) * env * 0.8;
    }
    if (hats) {
      const hStart = Math.floor((t + beat / 2) * SR);
      for (let i = 0; i < SR * 0.02 && hStart + i < n; i++) {
        const env = Math.exp(-i / (SR * 0.004));
        out[hStart + i] += (Math.random() * 2 - 1) * env * 0.25;
      }
    }
  }
  return out;
}

function synthChord(rootHz, intervals, seconds) {
  const n = Math.floor(seconds * SR);
  const out = new Float32Array(n);
  for (const semi of intervals) {
    const freq = rootHz * Math.pow(2, semi / 12);
    for (let i = 0; i < n; i++) {
      out[i] += Math.sin((2 * Math.PI * freq * i) / SR) * 0.12;
    }
  }
  return out;
}

function add(...parts) {
  const n = Math.max(...parts.map((p) => p.length));
  const out = new Float32Array(n);
  for (const p of parts) for (let i = 0; i < p.length; i++) out[i] += p[i];
  return out;
}

const C4 = 261.6255653;
const A3 = 220.0;

const cases = [
  { name: "clicks 120 bpm", mono: synthClicks(120, 8, { hats: true }), truthBpm: 120 },
  { name: "clicks 96 bpm", mono: synthClicks(96, 8), truthBpm: 96 },
  { name: "clicks 128 bpm", mono: synthClicks(128, 8), truthBpm: 128 },
  { name: "clicks 140 bpm", mono: synthClicks(140, 8, { hats: true }), truthBpm: 140 },
  {
    name: "song C major 120",
    mono: add(synthClicks(120, 10), synthChord(C4, [0, 4, 7, 12], 10)),
    truthBpm: 120,
    truthKey: { root: "C", mode: "major" },
  },
  {
    name: "song A minor 96",
    mono: add(synthClicks(96, 10), synthChord(A3, [0, 3, 7, 12], 10)),
    truthBpm: 96,
    truthKey: { root: "A", mode: "minor" },
  },
];

let failures = 0;
for (const c of cases) {
  const bpm = detectBpm(c.mono, SR).bpm;
  const bpmOk =
    Math.abs(bpm - c.truthBpm) <= 2 ||
    Math.abs(bpm * 2 - c.truthBpm) <= 2 ||
    Math.abs(bpm / 2 - c.truthBpm) <= 2;
  let keyOk = true;
  let key = null;
  if (c.truthKey) {
    key = detectKey(c.mono, SR);
    keyOk = key.root === c.truthKey.root && key.mode === c.truthKey.mode;
  }
  const ok = bpmOk && keyOk;
  if (!ok) failures += 1;
  console.log(
    `MEASURE ${JSON.stringify({
      name: c.name,
      ok,
      value: bpm,
      unit: "BPM",
      key: key ? key.label : undefined,
      detail: `truth ${c.truthBpm} BPM${c.truthKey ? ` ${c.truthKey.root} ${c.truthKey.mode}` : ""}, bounds ±2 or half/double`,
    })}`,
  );
}

process.exit(failures ? 1 : 0);
