"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { analyzeDeck, toMono, wrapBeat } from "../../lib/mashup/detect";
import { LiveMixer,
  encodeMp3,
  mashupDuration,
  renderOffline,
  type MixParams,
  encodeWav } from "../../lib/mashup/mixer";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import { reportEvent, taskAttemptId } from "../../lib/measure";

// The mashup tool — the site's whole free path lives in this component.
// Two files are decoded in the browser, analysed for tempo and key, and
// mixed into one timeline by a Web Audio graph. Nothing is uploaded and
// no /api route is called: the free path costs the operator nothing.

const OFFSET_MIN = -4;
const OFFSET_MAX = 4;

type ToolState = "idle" | "working" | "success" | "error";
type ErrorReason = "bad_file" | "too_long" | "decode";
type StageKey = "decode" | "readA" | "readB" | "sync";
type DeckFile = { file: File; name: string };

// --- measurement (owner-accounts.md, "Events") ------------------------------
// tool_job's follow-up kinds and the facts a job leaves behind. Only short
// scalars travel in events: never a file name, never anything that
// identifies the visitor.
type JobNext = "play" | "download" | "adjust" | "retry" | "another" | "leave";
type JobFacts = {
  outcome: "ok" | "error";
  reason?: ErrorReason;
  ms: number;
  dur_s?: number;
  fmt: string;
  tempo_gap_pct?: number;
  key_dist_st?: number;
};

const ROOT_SEMITONE: Record<string, number> = {
  C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6,
  G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11,
};

// Distance between the two songs' keys in semitones (0-6). An unknown root
// makes it undefined, and the event omits it rather than reporting a guess.
function keyDistanceSt(a: string, b: string): number | undefined {
  const ra = ROOT_SEMITONE[a];
  const rb = ROOT_SEMITONE[b];
  if (ra === undefined || rb === undefined) return undefined;
  const dist = Math.abs(ra - rb);
  return Math.min(dist, 12 - dist);
}

const fileExt = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";

class ToolError extends Error {
  constructor(readonly reason: ErrorReason) {
    super(reason);
  }
}

function formatOffset(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return `${rounded >= 0 ? "+" : "-"}${Math.abs(rounded).toFixed(1)}`;
}

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function slug(name: string): string {
  const base = name
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[^a-z0-9_-]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .toLowerCase();
  return base || "song";
}

export default function MashupMaker({ s }: { s: UiStrings }) {
  const [state, setState] = useState<ToolState>("idle");
  const [reason, setReason] = useState<ErrorReason | "">("");
  const [hint, setHint] = useState("");
  const [stage, setStage] = useState<StageKey>("decode");
  const [progress, setProgress] = useState(0);
  const [deckA, setDeckA] = useState<DeckFile | null>(null);
  const [deckB, setDeckB] = useState<DeckFile | null>(null);
  const [factsA, setFactsA] = useState("");
  const [factsB, setFactsB] = useState("");
  const [mix, setMix] = useState(60);
  const [offset, setOffset] = useState(1);
  const [example, setExample] = useState<"idle" | "loading" | "done" | "error">("idle");

  // The example reuses the visitor's exact path: real files into the same
  // hidden inputs, so analysis, mixing and export run as they would for a
  // visitor's own songs.
  async function loadExample() {
    setExample("loading");
    try {
      const [resA, resB] = await Promise.all([
        fetch("/examples/example-a.mp3"),
        fetch("/examples/example-b.mp3"),
      ]);
      if (!resA.ok || !resB.ok) throw new Error("example fetch failed");
      const [bufA, bufB] = await Promise.all([resA.arrayBuffer(), resB.arrayBuffer()]);
      const makeFiles = (buffer: ArrayBuffer, name: string) => {
        const transfer = new DataTransfer();
        transfer.items.add(new File([buffer], name, { type: "audio/mpeg" }));
        return transfer.files;
      };
      if (inputARef.current) {
        inputARef.current.files = makeFiles(bufA, "example-a.mp3");
        inputARef.current.dispatchEvent(new Event("change", { bubbles: true }));
      }
      if (inputBRef.current) {
        inputBRef.current.files = makeFiles(bufB, "example-b.mp3");
        inputBRef.current.dispatchEvent(new Event("change", { bubbles: true }));
      }
      await run();
      setExample("done");
    } catch {
      setExample("error");
    }
  }

  const [result, setResult] = useState<{ bpm: number; keyLabel: string; duration: number } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [encodePct, setEncodePct] = useState<number | null>(null);
  const [downloadUrl, setDownloadUrl] = useState("");
  const [plan, setPlan] = useState<{ tier: string; capSeconds: number }>({ tier: "free", capSeconds: 360 });
  const [wavBusy, setWavBusy] = useState(false);
  const capRef = useRef(360);
  const mixedRef = useRef<AudioBuffer | null>(null);
  const [fileName, setFileName] = useState("");

  const inputARef = useRef<HTMLInputElement | null>(null);
  const inputBRef = useRef<HTMLInputElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const fileARef = useRef<DeckFile | null>(null);
  const fileBRef = useRef<DeckFile | null>(null);
  const buffersRef = useRef<{ a: AudioBuffer; b: AudioBuffer } | null>(null);
  const metaRef = useRef<{ bpmA: number; keyLabel: string; ratio: number; align: number } | null>(null);
  const mixerRef = useRef<LiveMixer | null>(null);
  const urlRef = useRef("");
  const encodeToken = useRef(0);
  const lastEncoded = useRef("");
  const encodeTimer = useRef<number | null>(null);
  const stateRef = useRef(state);
  const mixRef = useRef(mix);
  const offsetRef = useRef(offset);

  stateRef.current = state;
  mixRef.current = mix;
  offsetRef.current = offset;

  const ready = Boolean(deckA && deckB) && state !== "working";

  // One job record per run; the visitor's first action after the result or
  // the failure flushes it as tool_job. task_start fires when a job actually
  // begins (never on page load), task_complete / task_error when it ends,
  // and the download click fires export — all through lib/measure.ts.
  const startedOnceRef = useRef(false);
  const jobStartMsRef = useRef(0);
  const jobFilesRef = useRef<{ a: DeckFile | null; b: DeckFile | null }>({ a: null, b: null });
  const jobFactsRef = useRef<JobFacts | null>(null);

  function flushJob(next: JobNext) {
    const job = jobFactsRef.current;
    if (!job) return;
    jobFactsRef.current = null;
    const { outcome, reason, ms, dur_s, fmt, tempo_gap_pct, key_dist_st } = job;
    reportEvent("tool_job", {
      next,
      outcome,
      ...(reason ? { reason } : {}),
      ...(ms !== undefined ? { ms } : {}),
      ...(dur_s !== undefined ? { dur_s } : {}),
      ...(fmt ? { fmt } : {}),
      ...(tempo_gap_pct !== undefined ? { tempo_gap_pct } : {}),
      ...(key_dist_st !== undefined ? { key_dist_st } : {}),
    });
  }

  function jobBegin(a: DeckFile, b: DeckFile) {
    jobStartMsRef.current = performance.now();
    jobFilesRef.current = { a, b };
    jobFactsRef.current = { outcome: "ok", ms: 0, fmt: `${fileExt(a.file.name)}+${fileExt(b.file.name)}` };
  }

  function jobEnd(outcome: JobFacts["outcome"], facts: Partial<JobFacts> = {}) {
    jobFactsRef.current = {
      ...(jobFactsRef.current ?? { fmt: "" }),
      ...facts,
      outcome,
      ms: Math.round(performance.now() - jobStartMsRef.current),
    };
  }

  // A visit that ends with a finished result and no further click still
  // reports its job (sendBeacon carries it on pagehide).
  useEffect(() => {
    const onHide = () => flushJob("leave");
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, []);

  function ensureCtx(): AudioContext {
    if (!ctxRef.current) ctxRef.current = new AudioContext();
    return ctxRef.current;
  }

  function fail(nextReason: ErrorReason, message: string) {
    setReason(nextReason);
    setState("error");
    setHint(message);
    jobEnd("error", { reason: nextReason });
    reportEvent("task_error", { reason: nextReason, attempt_id: taskAttemptId() });
  }

  async function decodeFile(file: File): Promise<AudioBuffer> {
    const ac = ensureCtx();
    try {
      const bytes = await file.arrayBuffer();
      return await ac.decodeAudioData(bytes);
    } catch {
      throw new ToolError("decode");
    }
  }

  async function run() {
    const fa = fileARef.current;
    const fb = fileBRef.current;
    if (!fa) {
      setHint(s.errors.needA);
      inputARef.current?.focus();
      return;
    }
    if (!fb) {
      setHint(s.errors.needB);
      inputBRef.current?.focus();
      return;
    }
    if (stateRef.current === "working") return;

    // task_start fires here, at the moment a job actually begins — never on
    // page load, and never for the empty-deck hints above. A start after the
    // first one on this page load reports retry; the finished job before it
    // flushes as retry/another.
    const sameJob = jobFilesRef.current.a === fa && jobFilesRef.current.b === fb;
    flushJob(sameJob ? "retry" : "another");
    const retry = startedOnceRef.current;
    startedOnceRef.current = true;
    jobBegin(fa, fb);
    reportEvent("task_start", retry ? { retry: true, attempt_id: taskAttemptId() } : { attempt_id: taskAttemptId() });
    setHint("");
    setReason("");
    setState("working");
    setProgress(3);
    setFactsA("");
    setFactsB("");
    setPlaying(false);
    setPos(0);
    setDownloadUrl("");
    setEncodePct(null);
    lastEncoded.current = "";
    mixerRef.current?.dispose();
    mixerRef.current = null;
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = "";
    }

    try {
      const stageTick = () => new Promise((resolve) => setTimeout(resolve, 16));
      setStage("decode");
      setProgress(8);
      const bufA = await decodeFile(fa.file);
      if (bufA.duration > capRef.current) throw new ToolError("too_long");
      setProgress(26);
      const bufB = await decodeFile(fb.file);
      if (bufB.duration > capRef.current) throw new ToolError("too_long");
      setProgress(42);

      setStage("readA");
      await stageTick();
      const infoA = analyzeDeck(
        toMono(bufA.getChannelData(0), bufA.numberOfChannels > 1 ? bufA.getChannelData(1) : undefined),
        bufA.sampleRate,
      );
      setFactsA(formatMessage(s.factsLine, { song: "A", bpm: Math.round(infoA.bpm), key: infoA.key.label }));
      setProgress(62);

      setStage("readB");
      await stageTick();
      const infoB = analyzeDeck(
        toMono(bufB.getChannelData(0), bufB.numberOfChannels > 1 ? bufB.getChannelData(1) : undefined),
        bufB.sampleRate,
      );
      // Fold the two detected tempos into the same musical octave before
      // rate-matching, so a harmonic (74 vs 185) does not become a 0.4x chipmunk.
      while (infoB.bpm / infoA.bpm >= 2) infoB.bpm /= 2;
      while (infoB.bpm / infoA.bpm < 0.5) infoB.bpm *= 2;
      setFactsB(formatMessage(s.factsLine, { song: "B", bpm: Math.round(infoB.bpm), key: infoB.key.label }));
      setProgress(82);

      setStage("sync");
      await stageTick();
      const ratio = Math.min(2, Math.max(0.5, infoA.bpm / infoB.bpm));
      const beat = 60 / infoA.bpm;
      const align = wrapBeat(infoA.phase - infoB.phase / ratio, beat);

      buffersRef.current = { a: bufA, b: bufB };
      metaRef.current = { bpmA: infoA.bpm, keyLabel: infoA.key.label, ratio, align };
      setResult({
        bpm: infoA.bpm,
        keyLabel: infoA.key.label,
        duration: mashupDuration(bufA, bufB, { mix: mixRef.current, offset: offsetRef.current, ratio, align }),
      });
      jobEnd("ok", {
        dur_s: Math.round(Math.max(bufA.duration, bufB.duration)),
        tempo_gap_pct: Math.round(Math.abs(((infoB.bpm - infoA.bpm) / infoA.bpm) * 100)),
        key_dist_st: keyDistanceSt(infoA.key.root, infoB.key.root),
      });
      reportEvent("task_complete", { attempt_id: taskAttemptId() });
      setState("success");
      setProgress(100);
    } catch (error) {
      if (error instanceof ToolError) {
        if (error.reason === "decode") {
          fail("decode", formatMessage(s.errors.decode, { name: fileARef.current?.name ?? fileBRef.current?.name ?? "the file" }));
        } else {
          fail(
          error.reason,
          error.reason === "too_long"
            ? formatMessage(s.errors.tooLong, { minutes: Math.round(capRef.current / 60) })
            : s.errors.badFile,
        );
        }
      } else {
        fail("decode", formatMessage(s.errors.decode, { name: "the file" }));
      }
    }
  }

  // The plan decides the song cap (6 minutes free, 12 minutes Pro) and adds
  // the lossless WAV download. Everything else about the mix is unchanged.
  useEffect(() => {
    let alive = true;
    fetch("/api/pay/plan")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!alive || !data) return;
        const cap = Number(data.song_cap_seconds) || 360;
        capRef.current = cap;
        setPlan({ tier: data.tier === "pro" ? "pro" : "free", capSeconds: cap });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // Keep the export in step with the sliders: any change after a result
  // re-renders the MP3 (debounced), so what downloads is what the sliders
  // say. The live preview follows instantly through the mixer.
  useEffect(() => {
    if (state !== "success") return;
    mixerRef.current?.setMix(mix);
    const signature = `${mix}|${offset}`;
    if (lastEncoded.current === signature) return;
    if (encodeTimer.current) window.clearTimeout(encodeTimer.current);
    setDownloadUrl((current) => {
      if (current && urlRef.current === current) URL.revokeObjectURL(current);
      return "";
    });
    urlRef.current = "";
    const token = ++encodeToken.current;
    encodeTimer.current = window.setTimeout(() => {
      void runEncode(token);
    }, 700);
    return () => {
      if (encodeTimer.current) window.clearTimeout(encodeTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mix, offset, state]);

  useEffect(() => {
    if (state !== "success") return;
    mixerRef.current?.setOffset(offset);
    const meta = metaRef.current;
    const bufs = buffersRef.current;
    if (meta && bufs) {
      const duration = mashupDuration(bufs.a, bufs.b, {
        mix: mixRef.current,
        offset: offsetRef.current,
        ratio: meta.ratio,
        align: meta.align,
      });
      setResult((current) => (current ? { ...current, duration } : current));
      setPos((current) => Math.min(current, duration));
    }
  }, [offset, state]);

  async function runEncode(token: number) {
    const bufs = buffersRef.current;
    const meta = metaRef.current;
    if (!bufs || !meta) return;
    setEncodePct(0);
    try {
      const mixed = await renderOffline(bufs.a, bufs.b, {
        mix: mixRef.current,
        offset: offsetRef.current,
        ratio: meta.ratio,
        align: meta.align,
      });
      mixedRef.current = mixed;
      if (token !== encodeToken.current) return;
      const blob = await encodeMp3(mixed, (fraction) => {
        if (token === encodeToken.current) setEncodePct(Math.round(fraction * 100));
      });
      if (token !== encodeToken.current) return;
      const name = `${slug(fileARef.current?.name ?? "song-a")}-x-${slug(fileBRef.current?.name ?? "song-b")}.mp3`;
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      const url = URL.createObjectURL(blob);
      urlRef.current = url;
      setFileName(name);
      setDownloadUrl(url);
      setEncodePct(null);
    } catch {
      if (token === encodeToken.current) setEncodePct(null);
    }
  }

  // Playback position while the mashup plays.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const mixer = mixerRef.current;
      if (mixer) {
        const at = mixer.position;
        if (at >= mixer.duration - 0.03 && !mixer.playing) {
          setPos(mixer.duration);
          setPlaying(false);
          return;
        }
        setPos(at);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  async function togglePlay() {
    const bufs = buffersRef.current;
    const meta = metaRef.current;
    if (!bufs || !meta) return;
    const ac = ensureCtx();
    if (ac.state === "suspended") await ac.resume();
    if (!mixerRef.current) {
      mixerRef.current = new LiveMixer(ac, bufs.a, bufs.b, {
        mix: mixRef.current,
        offset: offsetRef.current,
        ratio: meta.ratio,
        align: meta.align,
      });
    }
    const mixer = mixerRef.current;
    if (mixer.playing) {
      mixer.pause();
      setPos(mixer.position);
      setPlaying(false);
    } else {
      const from = pos >= mixer.duration - 0.05 ? 0 : pos;
      mixer.play(from);
      setPos(from);
      setPlaying(true);
    }
  }

  function downloadWav() {
    const mixed = mixedRef.current;
    if (!mixed || wavBusy) return;
    setWavBusy(true);
    try {
      const blob = encodeWav(mixed);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "mashup.wav";
      link.click();
      flushJob("download");
      reportEvent("export", { format: "wav" });
      window.setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    } finally {
      setWavBusy(false);
    }
  }

  function seekTo(value: number) {
    setPos(value);
    mixerRef.current?.seek(value);
  }

  function pickDeck(deck: "a" | "b", file: File) {
    const entry = { file, name: file.name };
    if (deck === "a") {
      fileARef.current = entry;
      setDeckA(entry);
    } else {
      fileBRef.current = entry;
      setDeckB(entry);
    }
    setHint("");
    if (stateRef.current === "error") {
      setState("idle");
      setReason("");
    }
  }

  function onInputChange(deck: "a" | "b") {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (file) pickDeck(deck, file);
    };
  }

  function startOver() {
    mixerRef.current?.dispose();
    mixerRef.current = null;
    if (encodeTimer.current) window.clearTimeout(encodeTimer.current);
    encodeToken.current += 1;
    lastEncoded.current = "";
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = "";
    buffersRef.current = null;
    metaRef.current = null;
    fileARef.current = null;
    fileBRef.current = null;
    if (inputARef.current) inputARef.current.value = "";
    if (inputBRef.current) inputBRef.current.value = "";
    setDeckA(null);
    setDeckB(null);
    setFactsA("");
    setFactsB("");
    setResult(null);
    setState("idle");
    setReason("");
    setHint("");
    setProgress(0);
    setPos(0);
    setPlaying(false);
    setEncodePct(null);
    setDownloadUrl("");
    setFileName("");
  }

  // The overlapped waveform: Song B above the centre line, Song A below,
  // drawn from the decoded peaks so it is the mix's own shape, not art.
  useEffect(() => {
    const canvas = document.getElementById("mashup-wave") as HTMLCanvasElement | null;
    const bufs = buffersRef.current;
    const meta = metaRef.current;
    if (!canvas || !bufs || !meta || state !== "success") return;
    const width = canvas.clientWidth || 600;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(84 * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, 84);

    const buckets = Math.min(600, Math.max(120, Math.floor(width / 2)));
    const duration = mashupDuration(bufs.a, bufs.b, {
      mix: mixRef.current,
      offset: offsetRef.current,
      ratio: meta.ratio,
      align: meta.align,
    });
    const startB = meta.align + offsetRef.current;
    const center = 42;
    const half = 36;

    const peaks = (buffer: AudioBuffer): number[] => {
      const data = buffer.getChannelData(0);
      const out = new Array<number>(buckets).fill(0);
      const size = Math.max(1, Math.floor(data.length / buckets));
      for (let i = 0; i < buckets; i++) {
        let max = 0;
        const from = i * size;
        const to = Math.min(data.length, from + size);
        for (let j = from; j < to; j += 16) {
          const v = Math.abs(data[j]);
          if (v > max) max = v;
        }
        out[i] = max;
      }
      return out;
    };

    const drawBand = (peakValues: number[], fromFrac: number, toFrac: number, up: boolean, color: string) => {
      const x0 = fromFrac * width;
      const x1 = toFrac * width;
      const band = Math.max(1, Math.floor(x1 - x0));
      ctx.fillStyle = color;
      for (let i = 0; i < band; i++) {
        const value = peakValues[Math.floor((i / band) * peakValues.length)] ?? 0;
        const h = Math.max(1, value * half);
        const x = x0 + i;
        if (up) ctx.fillRect(x, center - h, 1, h);
        else ctx.fillRect(x, center, 1, h);
      }
    };

    const peaksA = peaks(bufs.a);
    const peaksB = peaks(bufs.b);
    drawBand(peaksA, 0, bufs.a.duration / duration, false, "#f2b23c");
    drawBand(peaksB, Math.max(0, startB) / duration, (startB + bufs.b.duration / meta.ratio) / duration, true, "#58c2ae");

    const cursorX = duration > 0 ? (pos / duration) * width : 0;
    ctx.fillStyle = "#f1ece2";
    ctx.fillRect(Math.max(0, Math.min(width - 2, cursorX)), 4, 2, 76);
  }, [state, pos, mix, offset]);

  const balance = `${mix}/${100 - mix}`;

  return (
    <>
    <form
      className="tool"
      noValidate
      data-tool
      data-state={state}
      data-capability="mashup-maker"
      data-operation="tool-spec"
      data-task-reason={reason || undefined}
      title={reason ? s.errorTitles[reason] : undefined}
      onSubmit={(event) => {
        event.preventDefault();
        void run();
      }}
    >
      <div className="tool-slots">
        <div className="deck deck-a">
          <p className="deck-tag">
            <span className="deck-dot" aria-hidden />
            {s.deckA}
          </p>
          <label
            className="deck-drop"
            onDragOver={(event) => {
              event.preventDefault();
              event.currentTarget.classList.add("over");
            }}
            onDragLeave={(event) => event.currentTarget.classList.remove("over")}
            onDrop={(event) => {
              event.preventDefault();
              event.currentTarget.classList.remove("over");
              const file = event.dataTransfer.files?.[0];
              if (file) pickDeck("a", file);
            }}
          >
            <input
              ref={inputARef}
              type="file"
              accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac"
              className="deck-input"
              data-tool-input="song-a"
              onChange={onInputChange("a")}
            />
            <span className="deck-hint">{deckA ? deckA.name : s.deckHintA}</span>
            <span className="deck-btn" aria-hidden>
              {s.chooseFile}
            </span>
          </label>
          <p className="deck-meta">{factsA}</p>
        </div>
        <div className="deck deck-b">
          <p className="deck-tag">
            <span className="deck-dot" aria-hidden />
            {s.deckB}
          </p>
          <label
            className="deck-drop"
            onDragOver={(event) => {
              event.preventDefault();
              event.currentTarget.classList.add("over");
            }}
            onDragLeave={(event) => event.currentTarget.classList.remove("over")}
            onDrop={(event) => {
              event.preventDefault();
              event.currentTarget.classList.remove("over");
              const file = event.dataTransfer.files?.[0];
              if (file) pickDeck("b", file);
            }}
          >
            <input
              ref={inputBRef}
              type="file"
              accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac"
              className="deck-input"
              data-tool-input="song-b"
              onChange={onInputChange("b")}
            />
            <span className="deck-hint">{deckB ? deckB.name : s.deckHintB}</span>
            <span className="deck-btn" aria-hidden>
              {s.chooseFile}
            </span>
          </label>
          <p className="deck-meta">{factsB}</p>
        </div>
      </div>

      <div className="fields">
        <div className="field">
          <div className="field-head">
            <label htmlFor="mix-control">{s.mixLabel}</label>
            <output htmlFor="mix-control" className="slider-output">
              {balance}
            </output>
          </div>
          <input
            id="mix-control"
            className="field-input"
            type="range"
            min={0}
            max={100}
            step={1}
            value={mix}
            data-tool-input="mix"
            aria-label={s.mixLabel}
            onChange={(event) => setMix(Number(event.target.value))}
          />
        </div>
        <div className="field">
          <div className="field-head">
            <label htmlFor="offset-control">{s.offsetLabel}</label>
            <output htmlFor="offset-control" className="slider-output">
              {formatOffset(offset)} s
            </output>
          </div>
          <input
            id="offset-control"
            className="field-input"
            type="range"
            min={OFFSET_MIN}
            max={OFFSET_MAX}
            step={0.1}
            value={offset}
            data-tool-input="offset"
            aria-label={s.offsetLabel}
            onChange={(event) => setOffset(Number(event.target.value))}
          />
        </div>
        {state === "success" ? <p className="field-hint live-hint">{s.liveHint}</p> : null}
      </div>

      <div className="capability-actions">
        <button
          type="submit"
          className="btn btn-primary primary"
          data-jtbd-action
          aria-disabled={!ready ? true : undefined}
        >
          {state === "working" ? s.startWorking : ready ? s.startReady : s.startNotReady}
        </button>
        {hint && state !== "error" ? (
          <p className="notice" role="status">
            {hint}
          </p>
        ) : null}
        {state === "working" ? (
          <div className="progress-wrap">
            <div
              className="progress"
              role="progressbar"
              aria-label={s.progressLabel}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress)}
            >
              <div className="progress-fill" style={{ width: `${progress}%` }} />
            </div>
            <p className="stage-line">{s.stages[stage]}</p>
          </div>
        ) : null}
      </div>

      <div data-tool-output>
        {state === "error" ? (
          <p className="notice notice-bad" role="alert">
            {hint}
          </p>
        ) : null}
        {state === "success" && result ? (
          <div className="result">
            <dl className="readouts">
              <div className="readout">
                <dt>{s.tempoLabel}</dt>
                <dd>{result.bpm} BPM</dd>
              </div>
              <div className="readout">
                <dt>{s.balanceLabel}</dt>
                <dd>{balance}</dd>
              </div>
              <div className="readout">
                <dt>{s.offsetReadout}</dt>
                <dd>{formatOffset(offset)} s</dd>
              </div>
              <div className="readout">
                <dt>{s.keyLabel}</dt>
                <dd>{result.keyLabel}</dd>
              </div>
            </dl>

            <div className="wave-wrap" aria-hidden="true">
              <canvas id="mashup-wave" className="wave-canvas" />
            </div>

            <div className="play-row">
              <button type="button" className="btn btn-secondary play-btn" onClick={() => void togglePlay()}>
                {playing ? s.pause : s.play}
              </button>
              <input
                className="seek"
                type="range"
                min={0}
                max={Math.max(0.1, result.duration)}
                step={0.1}
                value={Math.min(pos, result.duration)}
                aria-label={s.seekLabel}
                onChange={(event) => seekTo(Number(event.target.value))}
              />
              <span className="time">
                {formatTime(pos)} / {formatTime(result.duration)}
              </span>
            </div>

            <div className="download-row">
              {downloadUrl ? (
                <a
                  className="btn btn-primary"
                  href={downloadUrl}
                  onClick={() => {
                    flushJob("download");
                    reportEvent("export", { format: "mp3" });
                  }} download={fileName}>
                  {s.download}
                </a>
              ) : encodePct !== null ? (
                <p className="stage-line" role="status">
                  {formatMessage(s.encoding, { pct: encodePct })}
                </p>
              ) : null}
              <button type="button" className="btn btn-ghost" onClick={startOver}>
                {s.startOver}
              </button>
              {plan.tier === "pro" ? (
                <button type="button" className="btn btn-secondary" onClick={downloadWav} disabled={wavBusy}>
                  {wavBusy ? s.wavBusyLabel : s.wavLabel}
                </button>
              ) : null}
              {downloadUrl ? <span className="field-hint">{s.downloadNote}</span> : null}
            </div>
          </div>
        ) : null}
      </div>

      <div className="example-row">
        <button
          type="button"
          className="example-btn"
          data-shipsite-example
          onClick={loadExample}
          disabled={example === "loading"}
        >
          {example === "loading" ? s.exampleLoading : s.exampleLabel}
        </button>
      </div>
    </form>
      <p className="example-credit" data-shipsite-example-credit>
        {example === "error" ? (
          <span className="example-fail">{s.exampleFail}</span>
        ) : (
          <>
            <a href="https://www.jamendo.com/track/20237" target="_blank" rel="noopener noreferrer">{s.exampleLinkA}</a>
            {" · "}
            <a href="https://www.jamendo.com/track/785434" target="_blank" rel="noopener noreferrer">{s.exampleLinkB}</a>
            {" · "}
            <a href="https://creativecommons.org/licenses/by/3.0/" rel="license">{s.exampleLicence}</a>
            {" · "}
            {s.exampleVia}
          </>
        )}
      </p>
    </>
  );
}
