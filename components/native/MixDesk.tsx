"use client";

// Mashup Maker — the mixer tool on the home page's first screen.
// Everything runs in the visitor's browser: decode → analyze (BPM, key) →
// beat-synced mix → MP3. Nothing is uploaded. Cloud renders are the paid
// plans' separate path, sold on /pricing/ — never given free here.

import { useCallback, useEffect, useRef, useState } from "react";
import type { UiStrings } from "@/lib/ui-strings";
import {
  analyzeTrack,
  encodeMp3,
  peakEnvelope,
  renderMashup,
  type TrackAnalysis,
} from "@/lib/mashup";
import { type PaywallOffer } from "@/components/Paywall";

type Props = { strings: UiStrings; offer?: PaywallOffer; lang?: string };

type LaneState = {
  file: File | null;
  buffer: AudioBuffer | null;
  analysis: TrackAnalysis | null;
};

const STAGES = ["sync", "align", "mix", "encode"] as const;

/** The cloud render's typical time, from the pricing contract's estimate (~60 s per render). */
const PAID_SECONDS = 60;

export default function MixDesk({ strings, lang }: Props) {
  const [a, setA] = useState<LaneState>({ file: null, buffer: null, analysis: null });
  const [b, setB] = useState<LaneState>({ file: null, buffer: null, analysis: null });
  const [crossfade, setCrossfade] = useState("8");
  const [state, setState] = useState<"idle" | "working" | "success" | "error">("idle");
  const [stage, setStage] = useState(0);
  const [progress, setProgress] = useState(0);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultSeconds, setResultSeconds] = useState(0);
  const [peaks, setPeaks] = useState<Float32Array | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [freeEstimate, setFreeEstimate] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [dragging, setDragging] = useState<"a" | "b" | null>(null);
  const [playing, setPlaying] = useState(false);
  const [seek, setSeek] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const inputA = useRef<HTMLInputElement | null>(null);
  const inputB = useRef<HTMLInputElement | null>(null);
  const startRef = useRef<HTMLButtonElement | null>(null);

  const ready = Boolean(a.analysis && b.analysis);
  const busy = state === "working";

  useEffect(() => {
    return () => { if (resultUrl) URL.revokeObjectURL(resultUrl); };
  }, [resultUrl]);

  const loadFile = useCallback(
    async (lane: "a" | "b", file: File) => {
      const set = lane === "a" ? setA : setB;
      const other = lane === "a" ? b : a;
      setNote(null);
      if (state === "error") { setState("idle"); setErrorDetail(null); }
      if (!/audio\/|\.(mp3|wav|m4a|flac|ogg|aac)$/i.test(file.type + " " + file.name)) {
        setState("error");
        setErrorDetail(strings.badFileDetail);
        return;
      }
      set({ file, buffer: null, analysis: null });
      try {
        const ctx = new AudioContext();
        const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
        await ctx.close();
        // Let the "Reading the track…" state paint before the analysis blocks.
        await new Promise((r) => setTimeout(r, 30));
        const analysis = analyzeTrack(buffer);
        set({ file, buffer, analysis });
        const dur = lane === "a" ? analysis.duration : other.analysis?.duration;
        const otherDur = lane === "a" ? other.analysis?.duration : analysis.duration;
        if (dur && otherDur) setFreeEstimate(Math.max(20, Math.round((dur + otherDur) * 0.5)));
      } catch {
        setState("error");
        setErrorDetail(strings.badFileDetail);
      }
    },
    [a, b, strings.badFileDetail, state],
  );

  const onPick = (lane: "a" | "b") => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void loadFile(lane, file);
  };

  const onDrop = (lane: "a" | "b") => (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(null);
    const file = e.dataTransfer.files?.[0];
    if (file) void loadFile(lane, file);
  };

  const notReady = async () => {
    const first = !a.analysis ? inputA.current : inputB.current;
    setHint(!a.analysis ? strings.trackALabel : strings.trackBLabel);
    first?.focus();
    first?.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  const start = async () => {
    if (!ready || busy) { void notReady(); return; }
    if (!a.buffer || !b.buffer || !a.analysis || !b.analysis) return;
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    setResultUrl(null); setResultBlob(null); setPeaks(null);
    setHint(null); setNote(null);
    setState("working");
    setStage(0); setProgress(5);
    try {
      const xf = Math.min(
        Math.max(0.5, Number(crossfade) || 8),
        a.buffer.duration * 0.9,
        b.buffer.duration * 0.9,
      );
      setProgress(20); setStage(0);
      await new Promise((r) => setTimeout(r, 40));
      setStage(1); setProgress(35);
      const mixed = await renderMashup(a.buffer, b.buffer, {
        bpmA: a.analysis.bpm,
        bpmB: b.analysis.bpm,
        crossfade: xf,
        phaseA: 0,
        phaseB: 0,
      });
      setStage(2); setProgress(65);
      await new Promise((r) => setTimeout(r, 40));
      setStage(3); setProgress(80);
      const blob = await encodeMp3(mixed);
      setProgress(100);
      const url = URL.createObjectURL(blob);
      setResultUrl(url); setResultBlob(blob);
      setResultSeconds(Math.round((mixed.length / mixed.sampleRate) * 10) / 10);
      setPeaks(peakEnvelope(mixed, 240));
      setState("success");
      requestAnimationFrame(() =>
        document.querySelector("[data-tool-output]")?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
      );
    } catch {
      setState("error");
      setErrorDetail(strings.badFileDetail);
    }
  };

  const stageLabel = [
    strings.workingDetail.replace("{step}", "Syncing the tempos"),
    strings.workingDetail.replace("{step}", "Lining up the beats"),
    strings.workingDetail.replace("{step}", "Mixing the crossfade"),
    strings.workingDetail.replace("{step}", "Encoding the MP3"),
  ][stage];

  const lane = (laneId: "a" | "b") => {
    const s = laneId === "a" ? a : b;
    const label = laneId === "a" ? strings.trackALabel : strings.trackBLabel;
    const hint = laneId === "a" ? strings.trackAHint : strings.trackBHint;
    const ref = laneId === "a" ? inputA : inputB;
    return (
      <div className={`mm-lane${dragging === laneId ? " is-drag" : ""}`}>
        <p className="mm-lane-label">{label}</p>
        <input
          ref={ref}
          type="file"
          accept="audio/*"
          data-tool-input={laneId === "a" ? "mkfa" : "mkfb"}
          aria-label={label}
          className="mm-file-input"
          onChange={onPick(laneId)}
          onDragOver={(e) => { e.preventDefault(); setDragging(laneId); }}
          onDragLeave={() => setDragging(null)}
          onDrop={onDrop(laneId)}
        />
        <div className="mm-drop" aria-hidden="true">
          <span className="mm-drop-icon" aria-hidden="true">♪</span>
          {s.analysis ? (
            <>
              <span className="mm-chosen">{strings.chosen.replace("{name}", s.file!.name).replace("{seconds}", String(s.analysis.duration))}</span>
              <span className="mm-readout">
                <strong>{strings.detectedBpm.replace("{bpm}", String(Math.round(s.analysis.bpm)))}</strong>
                <span>{strings.detectedKey.replace("{key}", s.analysis.key).replace("{camelot}", s.analysis.camelot)}</span>
              </span>
            </>
          ) : s.file ? (
            <span className="mm-chosen">{strings.analyzing}</span>
          ) : (
            <span className="mm-drop-hint">
              <span className="mm-drop-btn">{strings.chooseFile}</span>
              <span className="mm-drop-formats">{hint}</span>
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <section
      className="mm-desk"
      data-capability="mashup-mixer"
      data-operation="tool-spec"
      data-state={state}
      aria-label={strings.mixTitle}
    >
      <div className="mm-grid">
        {lane("a")}
        {lane("b")}
      </div>

      <div className="mm-xrow">
        <label className="mm-xlabel" htmlFor="mm-crossfade">{strings.crossfadeLabel}</label>
        <input
          id="mm-crossfade"
          className="mm-xinput"
          type="number"
          min={1}
          max={30}
          step={1}
          value={crossfade}
          placeholder="8"
          data-tool-input="crossfade"
          aria-label={strings.crossfadeLabel}
          onChange={(e) => {
            setCrossfade(e.target.value);
            if (state === "success") setNote(strings.crossfadeChanged.replace("{seconds}", e.target.value || "8"));
          }}
        />
        <span className="mm-xunit">{strings.crossfadeUnit}</span>
      </div>

      <button
        ref={startRef}
        type="button"
        className={`mm-start${ready && !busy ? " is-ready" : ""}`}
        data-jtbd-action
        aria-disabled={!ready || busy ? "true" : undefined}
        aria-busy={busy ? "true" : undefined}
        onClick={start}
      >
        {busy ? strings.workingTitle : ready ? strings.startReady : strings.startNotReady}
      </button>

      {hint && !busy ? (
        <p className="mm-hint" role="status">{hint} — {strings.startNotReady}</p>
      ) : null}
      {note ? <p className="mm-hint" role="status">{note}</p> : null}

      {busy ? (
        <div className="mm-working" data-tool-output>
          <p className="mm-working-title">{strings.workingTitle}</p>
          <p className="mm-working-stage" role="status">{stageLabel}</p>
          <div
            className="mm-progress"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress)}
            aria-label={strings.workingTitle}
          >
            <span className="mm-progress-fill" style={{ width: `${progress}%` }} />
          </div>
        </div>
      ) : null}

      {state === "error" && errorDetail ? (
        <div className="mm-error" role="alert">
          <p className="mm-error-title">{strings.errorTitle}</p>
          <p className="mm-error-detail">{errorDetail}</p>
          <button type="button" className="mm-retry" onClick={() => { setState("idle"); setErrorDetail(null); }}>
            {strings.retryLabel}
          </button>
        </div>
      ) : null}

      {state === "success" && resultUrl ? (
        <div className="mm-result" data-tool-output>
          <p className="mm-result-title">{strings.resultTitle}</p>
          {peaks ? <Waveform peaks={peaks} alt={strings.waveAlt} /> : null}
          <p className="mm-result-meta">
            {strings.detectedBpm.replace("{bpm}", String(Math.round(a.analysis!.bpm)))} · {strings.detectedKey.replace("{key}", a.analysis!.key).replace("{camelot}", a.analysis!.camelot)}{" | "}
            {strings.detectedBpm.replace("{bpm}", String(Math.round(b.analysis!.bpm)))} · {strings.detectedKey.replace("{key}", b.analysis!.key).replace("{camelot}", b.analysis!.camelot)} ·{" "}
            {strings.resultDuration.replace("{seconds}", String(resultSeconds))} · MP3
          </p>
          <audio
            ref={audioRef}
            src={resultUrl}
            className="mm-audio"
            preload="metadata"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => { setPlaying(false); setSeek(0); }}
            onTimeUpdate={() => {
              const el = audioRef.current;
              if (el) setSeek(el.currentTime);
            }}
          />
          <div className="mm-playrow">
            <button
              type="button"
              className="mm-play"
              aria-label={playing ? strings.pauseLabel : strings.playLabel}
              onClick={() => {
                const el = audioRef.current;
                if (!el) return;
                if (el.paused) { void el.play(); } else { el.pause(); }
              }}
            >
              {playing ? strings.pauseLabel : strings.playLabel}
            </button>
            <input
              className="mm-seek"
              type="range"
              min={0}
              max={resultSeconds || 1}
              step={0.1}
              value={seek}
              aria-label={strings.seekLabel}
              onChange={(e) => {
                const el = audioRef.current;
                if (el) el.currentTime = Number(e.target.value);
                setSeek(Number(e.target.value));
              }}
            />
          </div>
          <a
            className="mm-download"
            href={resultUrl}
            download={resultBlob ? "mashup.mp3" : undefined}
            type="audio/mpeg"
          >
            {strings.downloadLabel}
          </a>
        </div>
      ) : null}
    </section>
  );
}

/** The result's own picture: the finished mashup's peak envelope, drawn from the render. */
function Waveform({ peaks, alt }: { peaks: Float32Array; alt: string }) {
  const w = 600;
  const h = 72;
  const step = Math.max(1, Math.floor(peaks.length / w));
  const bars: number[] = [];
  for (let x = 0; x < w; x += 2) {
    let peak = 0;
    for (let i = x * step; i < Math.min(peaks.length, (x + 1) * step); i++) peak = Math.max(peak, peaks[i]);
    bars.push(peak);
  }
  const max = Math.max(...bars, 0.001);
  return (
    <svg className="mm-wave" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={alt} preserveAspectRatio="none">
      {bars.map((v, i) => {
        const barH = Math.max(2, (v / max) * (h - 8));
        return <rect key={i} x={i * 2} y={(h - barH) / 2} width={1.4} height={barH} rx={0.7} className="mm-wave-bar" />;
      })}
    </svg>
  );
}
