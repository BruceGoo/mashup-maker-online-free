// Mixing the two decks into one timeline, in the browser's Web Audio graph.
//
// Song A plays from time 0 at its own tempo; Song B is resampled by
// playbackRate to Song A's tempo, has its bass eased back with a highpass
// (so the two basslines do not fight), and is placed by the automatic beat
// alignment plus the visitor's offset. The same graph is wired once for
// live preview (LiveMixer) and once offline for the MP3 export.

export type MixParams = {
  /** 0-100, Song A's share of the balance. */
  mix: number;
  /** Seconds; positive nudges Song B later. */
  offset: number;
  /** Song B playbackRate that matches its tempo to Song A's. */
  ratio: number;
  /** Automatic beat alignment, seconds added before the offset. */
  align: number;
};

const BASS_CUT_HZ = 150;

export function mashupDuration(a: AudioBuffer, b: AudioBuffer, p: MixParams): number {
  const startB = p.align + p.offset;
  return Math.max(a.duration, startB + b.duration / p.ratio);
}

export type WiredGraph = {
  gainA: GainNode;
  gainB: GainNode;
  sources: AudioBufferSourceNode[];
};

export function wireGraph(
  ctx: BaseAudioContext,
  a: AudioBuffer,
  b: AudioBuffer,
  p: MixParams,
  dest: AudioNode,
  from = 0,
  now?: number,
): WiredGraph {
  const theta = (p.mix / 100) * (Math.PI / 2);
  const startB = p.align + p.offset;
  const at = now ?? ctx.currentTime;

  const master = ctx.createGain();
  master.gain.value = 0.95;
  master.connect(dest);

  const gainA = ctx.createGain();
  gainA.gain.value = Math.cos(theta) * 0.9;
  gainA.connect(master);

  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = BASS_CUT_HZ;
  hp.Q.value = 0.71;
  const gainB = ctx.createGain();
  gainB.gain.value = Math.sin(theta) * 0.9;
  hp.connect(gainB);
  gainB.connect(master);

  const sources: AudioBufferSourceNode[] = [];

  if (from < a.duration - 0.01) {
    const src = ctx.createBufferSource();
    src.buffer = a;
    src.connect(gainA);
    src.start(at, Math.max(0, from));
    sources.push(src);
  }

  const durB = startB + b.duration / p.ratio;
  if (from < durB - 0.01) {
    const bufferOffset = Math.max(0, from - startB) * p.ratio;
    if (bufferOffset < b.duration - 0.01) {
      const src = ctx.createBufferSource();
      src.buffer = b;
      src.playbackRate.value = p.ratio;
      src.connect(hp);
      src.start(at + Math.max(0, startB - from), bufferOffset);
      sources.push(src);
    }
  }

  return { gainA, gainB, sources };
}

export async function renderOffline(a: AudioBuffer, b: AudioBuffer, p: MixParams): Promise<AudioBuffer> {
  const sampleRate = a.sampleRate;
  const frames = Math.max(1, Math.ceil(mashupDuration(a, b, p) * sampleRate));
  const ctx = new OfflineAudioContext(2, frames, sampleRate);
  wireGraph(ctx, a, b, p, ctx.destination, 0, 0);
  return await ctx.startRendering();
}

export class LiveMixer {
  private ctx: AudioContext;
  private a: AudioBuffer;
  private b: AudioBuffer;
  private p: MixParams;
  private wired: WiredGraph | null = null;
  private from = 0;
  private startedAt = 0;
  private isPlaying = false;

  constructor(ctx: AudioContext, a: AudioBuffer, b: AudioBuffer, p: MixParams) {
    this.ctx = ctx;
    this.a = a;
    this.b = b;
    this.p = { ...p };
  }

  get duration(): number {
    return mashupDuration(this.a, this.b, this.p);
  }

  get playing(): boolean {
    return this.isPlaying;
  }

  get position(): number {
    if (!this.isPlaying) return this.from;
    return Math.min(this.duration, this.from + (this.ctx.currentTime - this.startedAt));
  }

  play(from: number) {
    this.stopSources();
    this.from = Math.max(0, Math.min(from, this.duration - 0.05));
    this.startedAt = this.ctx.currentTime;
    this.wired = wireGraph(this.ctx, this.a, this.b, this.p, this.ctx.destination, this.from);
    this.isPlaying = true;
  }

  pause() {
    if (this.isPlaying) this.from = this.position;
    this.stopSources();
    this.isPlaying = false;
  }

  seek(to: number) {
    if (this.isPlaying) {
      this.play(to);
    } else {
      this.from = Math.max(0, Math.min(to, this.duration));
    }
  }

  setMix(mix: number) {
    this.p = { ...this.p, mix };
    if (this.wired && this.isPlaying) {
      const theta = (mix / 100) * (Math.PI / 2);
      this.wired.gainA.gain.setTargetAtTime(Math.cos(theta) * 0.9, this.ctx.currentTime, 0.03);
      this.wired.gainB.gain.setTargetAtTime(Math.sin(theta) * 0.9, this.ctx.currentTime, 0.03);
    }
  }

  setOffset(offset: number) {
    this.p = { ...this.p, offset };
    if (this.isPlaying) this.play(this.position);
  }

  dispose() {
    this.stopSources();
    this.isPlaying = false;
  }

  private stopSources() {
    if (!this.wired) return;
    for (const src of this.wired.sources) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
      src.disconnect();
    }
    this.wired.gainA.disconnect();
    this.wired.gainB.disconnect();
    this.wired = null;
  }
}

type LameEncoderCtor = new (
  channels: number,
  sampleRate: number,
  kbps: number,
) => {
  encodeBuffer(left: Int16Array, right?: Int16Array): Int8Array;
  flush(): Int8Array;
};
type LameModule = { Mp3Encoder: LameEncoderCtor };

function to16(f32: Float32Array): Int16Array {
  const out = new Int16Array(f32.length);
  for (let i = 0; i < f32.length; i++) {
    const v = Math.max(-1, Math.min(1, f32[i]));
    out[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
  }
  return out;
}

/** Encode a rendered mix to MP3 (192 kbps stereo), reporting progress. */
export async function encodeMp3(buffer: AudioBuffer, onProgress: (fraction: number) => void): Promise<Blob> {
  const lame = (await import("@breezystack/lamejs")) as unknown as LameModule;
  const channels = Math.min(2, buffer.numberOfChannels);
  const encoder = new lame.Mp3Encoder(channels, buffer.sampleRate, 192);
  const left = to16(buffer.getChannelData(0));
  const right = channels > 1 ? to16(buffer.getChannelData(1)) : left;
  const blockSize = 1152 * 8;
  const parts: Uint8Array<ArrayBuffer>[] = [];
  for (let i = 0; i < left.length; i += blockSize) {
    const chunk = encoder.encodeBuffer(left.subarray(i, i + blockSize), right.subarray(i, i + blockSize));
    if (chunk.length > 0) {
      const copy = new Uint8Array(chunk.length);
      copy.set(chunk);
      parts.push(copy);
    }
    onProgress(Math.min(1, (i + blockSize) / left.length));
    if ((i / blockSize) % 8 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  const rest = encoder.flush();
  if (rest.length > 0) parts.push(new Uint8Array(rest));
  return new Blob(parts, { type: "audio/mpeg" });
}

/** Lossless WAV export for Pro plans: PCM16 RIFF, same mix as the MP3. */
export function encodeWav(buffer: AudioBuffer): Blob {
  const channels = Math.min(2, buffer.numberOfChannels);
  const frames = buffer.length;
  const blockAlign = channels * 2;
  const dataSize = frames * blockAlign;
  const view = new DataView(new ArrayBuffer(44 + dataSize));
  const writeStr = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);
  const chans: Float32Array[] = [];
  for (let c = 0; c < channels; c++) chans.push(buffer.getChannelData(c));
  let off = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < channels; c++) {
      const v = Math.max(-1, Math.min(1, chans[c][i]));
      view.setInt16(off, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      off += 2;
    }
  }
  return new Blob([view.buffer], { type: "audio/wav" });
}
