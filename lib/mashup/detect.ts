// Pure audio analysis for the mashup engine: tempo, beat phase and key.
//
// Everything here runs on plain Float32Array samples, so node can compile
// and test it (checks/measure-engine.mjs) against synthetic signals with a
// known tempo and key. The browser tool feeds decoded AudioBuffer channels
// into the same functions, so what the tests prove is what visitors get.

export function toMono(left: Float32Array, right?: Float32Array | null): Float32Array {
  if (!right || right.length !== left.length) return left.slice();
  const out = new Float32Array(left.length);
  for (let i = 0; i < left.length; i++) out[i] = (left[i] + right[i]) / 2;
  return out;
}

/** Short-time energy flux: attacks light up, sustained sound does not. */
export function onsetEnvelope(mono: Float32Array, hop = 512, win = 1024): Float32Array {
  const frames = Math.max(1, Math.floor((mono.length - win) / hop) + 1);
  const energy = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    const start = f * hop;
    for (let i = start; i < start + win; i += 2) {
      const v = mono[i] ?? 0;
      sum += v * v;
    }
    energy[f] = sum;
  }
  const env = new Float32Array(frames);
  const span = 8; // local mean window, in frames, on each side
  for (let f = 0; f < frames; f++) {
    let local = 0;
    let n = 0;
    const from = Math.max(0, f - span);
    const to = Math.min(frames - 1, f + span);
    for (let k = from; k <= to; k++) {
      local += energy[k];
      n++;
    }
    const flux = energy[f] - local / n;
    env[f] = flux > 0 ? flux : 0;
  }
  let max = 0;
  for (let i = 0; i < frames; i++) if (env[i] > max) max = env[i];
  if (max > 0) for (let i = 0; i < frames; i++) env[i] /= max;
  return env;
}

export type BpmResult = { bpm: number; strength: number };

/**
 * Autocorrelation of the onset envelope over 60-180 BPM, gently pulled
 * toward 120 BPM so a steady pulse does not get read at half or double.
 * The lag's slower twin (lag*2) reinforces the fundamental, which keeps
 * real songs with weaker downbeats on their true tempo.
 */
export function detectBpmFromEnv(
  env: Float32Array,
  fps: number,
  opts?: { min?: number; max?: number; prior?: number },
): BpmResult {
  const min = opts?.min ?? 60;
  const max = opts?.max ?? 180;
  const prior = opts?.prior ?? 120;
  const minLag = Math.max(2, Math.floor((fps * 60) / max));
  const maxLag = Math.min(env.length - 2, Math.ceil((fps * 60) / min));
  if (maxLag <= minLag) return { bpm: prior, strength: 0 };

  let mean = 0;
  for (let i = 0; i < env.length; i++) mean += env[i];
  mean /= env.length;

  const raw = new Float64Array(maxLag + 1);
  let avgRaw = 0;
  let lagCount = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    const n = env.length - lag;
    for (let i = 0; i < n; i++) sum += (env[i] - mean) * (env[i + lag] - mean);
    raw[lag] = sum / n;
    avgRaw += raw[lag];
    lagCount++;
  }
  avgRaw = avgRaw / Math.max(1, lagCount);

  let bestLag = -1;
  let bestScore = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const bpm = (60 * fps) / lag;
    let score = Math.max(0, raw[lag]);
    const half = lag * 2;
    if (half <= maxLag) score += 0.5 * Math.max(0, raw[half]);
    const priorPull = Math.exp(-0.5 * (((bpm - prior) / 18) ** 2));
    score *= 0.65 + 0.35 * priorPull;
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }

  let bpm = (60 * fps) / bestLag;
  const nearest = Math.round(bpm);
  if (Math.abs(bpm - nearest) < 0.6 && nearest >= min && nearest <= max) bpm = nearest;
  else bpm = Math.round(bpm * 10) / 10;

  const denom = Math.abs(avgRaw) + 1e-9;
  return { bpm, strength: bestScore / denom };
}

export function detectBpm(
  mono: Float32Array,
  sampleRate: number,
  opts?: { min?: number; max?: number; prior?: number },
): BpmResult {
  return detectBpmFromEnv(onsetEnvelope(mono), sampleRate / 512, opts);
}

/** Where the beat grid sits, in seconds inside one beat period. */
export function beatPhase(env: Float32Array, fps: number, bpm: number): number {
  const beat = 60 / bpm;
  const steps = 32;
  let bestPhase = 0;
  let bestSum = -1;
  for (let s = 0; s < steps; s++) {
    const phase = (s / steps) * beat;
    let sum = 0;
    for (let t = phase; t < env.length / fps; t += beat) {
      const idx = Math.round(t * fps);
      const a = env[idx - 1] ?? 0;
      const b = env[idx] ?? 0;
      const c = env[idx + 1] ?? 0;
      sum += Math.max(a, b, c);
    }
    if (sum > bestSum) {
      bestSum = sum;
      bestPhase = phase;
    }
  }
  return bestPhase;
}

const PITCHES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const KRUMHANSL_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KRUMHANSL_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
/** Camelot number of each major root, C first (C major = 8B). */
const CAMELOT_MAJOR = [8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6, 1];

function goertzel(x: Float32Array, sampleRate: number, freq: number, from: number, to: number): number {
  const w = (2 * Math.PI * freq) / sampleRate;
  const coeff = 2 * Math.cos(w);
  const n0 = Math.max(0, from);
  const n1 = Math.min(x.length, to);
  let s1 = 0;
  let s2 = 0;
  for (let i = n0; i < n1; i++) {
    const s0 = x[i] + coeff * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  const power = s1 * s1 + s2 * s2 - coeff * s1 * s2;
  return Math.sqrt(Math.max(0, power)) / Math.max(1, n1 - n0);
}

export type KeyResult = { root: string; mode: "major" | "minor"; camelot: string; label: string };

/**
 * Key from a chroma vector: Goertzel magnitudes at every pitch from C3 to
 * B5, folded into 12 pitch classes, correlated against the Krumhansl
 * major/minor profiles. Long songs are sampled from five windows spread
 * across the track so the pass stays fast; short files are read whole.
 */
export function detectKey(mono: Float32Array, sampleRate: number): KeyResult {
  const total = mono.length;
  const win = Math.min(total, Math.floor(sampleRate * 10));
  const windows: Array<[number, number]> = [];
  if (total <= win * 1.5) {
    windows.push([0, total]);
  } else {
    for (let k = 0; k < 5; k++) {
      const start = Math.floor(((k + 0.5) / 5) * (total - win));
      windows.push([start, start + win]);
    }
  }

  const chroma = new Array<number>(12).fill(0);
  for (const [from, to] of windows) {
    for (let midi = 48; midi <= 83; midi++) {
      const freq = 440 * Math.pow(2, (midi - 69) / 12);
      chroma[midi % 12] += goertzel(mono, sampleRate, freq, from, to);
    }
  }

  let norm = 0;
  for (const v of chroma) norm += v * v;
  norm = Math.sqrt(norm) || 1;
  const vec = chroma.map((v) => v / norm);

  let best = -2;
  let bestRoot = 0;
  let bestMode: "major" | "minor" = "major";
  for (let root = 0; root < 12; root++) {
    for (const mode of ["major", "minor"] as const) {
      const profile = mode === "major" ? KRUMHANSL_MAJOR : KRUMHANSL_MINOR;
      let dot = 0;
      let vm = 0;
      let pm = 0;
      let vv = 0;
      let pv = 0;
      for (let i = 0; i < 12; i++) {
        const v = vec[(root + i) % 12];
        const p = profile[i];
        dot += v * p;
        vm += v;
        pm += p;
        vv += v * v;
        pv += p * p;
      }
      const cov = dot - (vm * pm) / 12;
      const spread = Math.sqrt(Math.max(1e-12, vv - (vm * vm) / 12) * Math.max(1e-12, pv - (pm * pm) / 12));
      const corr = cov / spread;
      if (corr > best) {
        best = corr;
        bestRoot = root;
        bestMode = mode;
      }
    }
  }

  const number = bestMode === "major" ? CAMELOT_MAJOR[bestRoot] : CAMELOT_MAJOR[(bestRoot + 3) % 12];
  const camelot = `${number}${bestMode === "major" ? "B" : "A"}`;
  const label = `${PITCHES[bestRoot]} ${bestMode} (${camelot})`;
  return { root: PITCHES[bestRoot], mode: bestMode, camelot, label };
}

export type DeckAnalysis = {
  bpm: number;
  phase: number;
  key: KeyResult;
};

/** One pass per deck: envelope once, tempo + phase + key from it. */
export function analyzeDeck(mono: Float32Array, sampleRate: number): DeckAnalysis {
  const env = onsetEnvelope(mono);
  const fps = sampleRate / 512;
  const { bpm } = detectBpmFromEnv(env, fps);
  const phase = beatPhase(env, fps, bpm);
  const key = detectKey(mono, sampleRate);
  return { bpm, phase, key };
}

/** Wrap a beat-space offset into [0, beat). */
export function wrapBeat(value: number, beat: number): number {
  const wrapped = value % beat;
  return wrapped < 0 ? wrapped + beat : wrapped;
}
