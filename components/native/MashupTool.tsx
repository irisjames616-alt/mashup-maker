"use client";

// The mashup tool: two drop decks, tempo/key detection, the blend, a player
// and the MP3 download. Everything runs in the visitor's browser tab.

import { useCallback, useEffect, useRef, useState } from "react";
import { analyzeTrack } from "../../lib/audio/analyze";
import { blendTracks } from "../../lib/audio/mix";
import { encodeMp3 } from "../../lib/audio/mp3";
import Link from "next/link";
import { formatMessage, type UiStrings } from "../../lib/ui-strings";
import { track } from "../../lib/track";

type Track = {
  name: string;
  buffer: AudioBuffer;
  bpm: number;
  bpmConfident: boolean;
  keyLabel: string;
  camelot: string;
  keyConfident: boolean;
};

type SlotId = "a" | "b";

type Phase =
  | { kind: "idle" }
  | { kind: "error"; message: string }
  | { kind: "working"; stage: "blend" | "encode"; progress: number }
  | { kind: "done" };

const MAX_FILE_BYTES = 80 * 1024 * 1024;
const MAX_LIMIT_LABEL = "80 MB";
const FREE_TRACK_SECONDS = 180;
const FREE_MASHUPS_PER_MONTH = 10;

function monthKey(): string {
  const d = new Date();
  return `mm-count-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Mashups already made this calendar month, counted in this browser only. */
function readMonthCount(): number {
  if (typeof window === "undefined") return 0;
  const n = Number(window.localStorage.getItem(monthKey()) ?? "0");
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function trackOverLimit(track: Track | null): boolean {
  return track ? track.buffer.duration > FREE_TRACK_SECONDS : false;
}

/** The first FREE_TRACK_SECONDS of a buffer, for the free plan; pass anything else through. */
function freeClip(ctx: AudioContext | null, buffer: AudioBuffer): AudioBuffer {
  if (!ctx || buffer.duration <= FREE_TRACK_SECONDS) return buffer;
  const frames = Math.min(buffer.length, Math.floor(FREE_TRACK_SECONDS * buffer.sampleRate));
  const out = ctx.createBuffer(buffer.numberOfChannels, frames, buffer.sampleRate);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    out.copyToChannel(buffer.getChannelData(c).subarray(0, frames), c);
  }
  return out;
}

export default function MashupTool({ strings: t }: { strings: UiStrings }) {
  const [tracks, setTracks] = useState<Record<SlotId, Track | null>>({ a: null, b: null });
  const [loading, setLoading] = useState<Record<SlotId, boolean>>({ a: false, b: false });
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [dragging, setDragging] = useState<SlotId | null>(null);

  const contextRef = useRef<AudioContext | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const deckARef = useRef<HTMLDivElement | null>(null);
  const deckBRef = useRef<HTMLDivElement | null>(null);
  const resultRef = useRef<HTMLDivElement | null>(null);

  const [result, setResult] = useState<{ url: string; duration: number; peaks: number[] } | null>(null);
  const [plan, setPlan] = useState<"free" | "paid">("free");
  const [keysBound, setKeysBound] = useState(false);
  const [mashupsThisMonth, setMashupsThisMonth] = useState(0);

  // The monthly count lives in this browser (free use needs no account), so
  // it is read after mount to keep the server and client render identical.
  useEffect(() => {
    setMashupsThisMonth(readMonthCount());
  }, []);

  const context = useCallback(() => {
    if (!contextRef.current) {
      contextRef.current = new AudioContext();
    }
    return contextRef.current;
  }, []);

  useEffect(() => () => {}, []);

  // The plan follows the visitor's account; without one, the free limits apply.
  // One call tells us both the payment setup and the plan, so no unauthenticated
  // /api/auth/me request (which answers 401 by contract) ever fires.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/pay/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { keysBound?: boolean; plan?: string } | null) => {
        if (!cancelled && data) {
          setKeysBound(Boolean(data.keysBound));
          const p = data.plan ?? "free";
          setPlan(!p || p === "free" ? "free" : "paid");
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Draw the waveform whenever a result exists.
  useEffect(() => {
    if (!result || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const parent = canvas.parentElement;
    if (!parent) return;
    const width = parent.clientWidth;
    const height = 96;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);
    const styles = getComputedStyle(document.documentElement);
    ctx.fillStyle = styles.getPropertyValue("--accent").trim() || "#D6F252";
    const bar = width / result.peaks.length;
    const mid = height / 2;
    result.peaks.forEach((p, i) => {
      const h = Math.max(2, p * (height - 8));
      ctx.fillRect(i * bar, mid - h / 2, Math.max(1.5, bar * 0.7), h);
    });
  }, [result]);

  async function loadFile(slot: SlotId, file: File) {
    if (!/\.(mp3|wav|m4a|aac|ogg|oga|flac|webm)$/i.test(file.name) && !file.type.startsWith("audio/")) {
      setPhase({ kind: "error", message: t.errorDecode });
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setPhase({ kind: "error", message: formatMessage(t.errorTooLarge, { limit: MAX_LIMIT_LABEL }) });
      return;
    }
    setLoading((s) => ({ ...s, [slot]: true }));
    setPhase({ kind: "idle" });
    try {
      const bytes = await file.arrayBuffer();
      const buffer = await context().decodeAudioData(bytes);
      const analysis = analyzeTrack(buffer);
      setTracks((s) => ({
        ...s,
        [slot]: {
          name: file.name,
          buffer,
          bpm: analysis.bpm,
          bpmConfident: analysis.bpmConfident,
          keyLabel: analysis.key.label,
          camelot: analysis.key.camelot,
          keyConfident: analysis.key.confident,
        },
      }));
    } catch {
      setPhase({ kind: "error", message: t.errorDecode });
    } finally {
      setLoading((s) => ({ ...s, [slot]: false }));
    }
  }

  async function loadExample(slot: SlotId, url: string, name: string) {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      await loadFile(slot, new File([blob], name));
    } catch {
      setPhase({ kind: "error", message: t.errorDecode });
    }
  }

  function removeTrack(slot: SlotId) {
    setTracks((s) => ({ ...s, [slot]: null }));
    setPhase({ kind: "idle" });
  }

  const ready = Boolean(tracks.a && tracks.b);
  const working = phase.kind === "working";
  const overLimit = plan === "free" && (trackOverLimit(tracks.a) || trackOverLimit(tracks.b));
  const monthlyLimitReached = plan === "free" && mashupsThisMonth >= FREE_MASHUPS_PER_MONTH;

  async function start() {
    const a = tracks.a;
    const b = tracks.b;
    if (!a || !b || working) return;
    track("task_start", { operation: "browser-mashup" });
    setPlaying(false);
    setPosition(0);
    try {
      setPhase({ kind: "working", stage: "blend", progress: 0 });
      const mixed = await blendTracks(freeClip(context(), a.buffer), freeClip(context(), b.buffer), a.bpm, b.bpm, (p) =>
        setPhase({ kind: "working", stage: "blend", progress: p }),
      );
      setPhase({ kind: "working", stage: "encode", progress: 0.7 });
      const blob = await encodeMp3(mixed.channels, mixed.sampleRate, 192, (p) =>
        setPhase({ kind: "working", stage: "encode", progress: p }),
      );
      const url = URL.createObjectURL(blob);
      setResult((old) => {
        if (old) URL.revokeObjectURL(old.url);
        return { url, duration: mixed.durationSec, peaks: mixed.peaks };
      });
      setPhase({ kind: "done" });
      track("task_complete", { operation: "browser-mashup", durationSec: Math.round(mixed.durationSec) });
      if (plan === "free") {
        const next = readMonthCount() + 1;
        try {
          window.localStorage.setItem(monthKey(), String(next));
        } catch {}
        setMashupsThisMonth(next);
      }
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ block: "nearest" }));
    } catch {
      setPhase({ kind: "error", message: t.errorGeneric });
    }
  }

  function togglePlay() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      void audio.play();
    } else {
      audio.pause();
    }
  }

  function seek(e: React.ChangeEvent<HTMLInputElement>) {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = Number(e.target.value);
    setPosition(audio.currentTime);
  }

  function primaryClick() {
    if (!ready) {
      (tracks.a ? deckBRef : deckARef).current?.scrollIntoView({ block: "center" });
      (tracks.a ? deckBRef : deckARef).current?.focus();
      return;
    }
    void start();
  }

  const stageText = phase.kind === "working" ? (phase.stage === "blend" ? t.stageBlend : t.stageEncode) : "";

  function Deck({ slot }: { slot: SlotId }) {
    const track = tracks[slot];
    const ref = slot === "a" ? deckARef : deckBRef;
    return (
      <div
        ref={ref}
        tabIndex={0}
        className={`drop-deck mm-deck${dragging === slot ? " is-dragover" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(slot); }}
        onDragLeave={() => setDragging(null)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(null);
          const file = e.dataTransfer.files?.[0];
          if (file) void loadFile(slot, file);
        }}
      >
        <div className="mm-deck-head">
          <span className="mm-deck-tag">{slot === "a" ? t.deckA : t.deckB}</span>
          <span className="mm-deck-hint">{slot === "a" ? t.deckAHint : t.deckBHint}</span>
        </div>
        {loading[slot] ? (
          <p className="mm-deck-body" aria-live="polite">{t.reading}</p>
        ) : track ? (
          <div className="mm-deck-body mm-deck-loaded">
            <p className="mm-track-name">{track.name}</p>
            <p className="mm-readouts">
              <span className="mm-readout">{Math.round(track.bpm)} {t.bpmLabel}</span>
              <span className="mm-readout">{t.keyLabel} {track.keyLabel} · {track.camelot}</span>
            </p>
            {(track.bpmConfident === false || track.keyConfident === false) && (
              <p className="mm-note">{t.detectNote}</p>
            )}
            <div className="mm-deck-actions">
              <label className="mm-quiet-link">
                <input
                  type="file"
                  data-tool-input={slot === "a" ? "tracka" : "trackb"}
                  accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) void loadFile(slot, f); }}
                />
                {t.changeTrack}
              </label>
              <button type="button" className="mm-quiet-link" onClick={() => removeTrack(slot)}>
                {t.removeTrack}
              </button>
            </div>
          </div>
        ) : (
          <div className="mm-deck-body">
            <label className="mm-choose">
              <input
                type="file"
                data-tool-input={slot === "a" ? "tracka" : "trackb"}
                accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void loadFile(slot, f); }}
              />
              <span aria-hidden="true" className="mm-upload-icon">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 16V4m0 0L7 9m5-5 5 5" />
                  <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                </svg>
              </span>
              <span className="mm-choose-copy">
                <span className="mm-choose-cta">{t.chooseFile}</span>
                <span className="mm-choose-sub">{t.dropHint}</span>
              </span>
            </label>
          </div>
        )}
      </div>
    );
  }

  return (
    <section
      className="mm-tool"
      aria-label={t.toolName}
      data-capability="browser-mashup"
      data-operation="browser-mashup"
      data-state={phase.kind === "working" ? "working" : phase.kind === "error" ? "error" : phase.kind === "done" ? "success" : "idle"}
    >
      <div className="mm-deck-grid">
        <Deck slot="a" />
        <Deck slot="b" />
      </div>

      <div className="mm-examples">
        <button
          type="button"
          className="mm-quiet-link"
          data-shipsite-example
          onClick={() => void loadExample("a", "/examples/miss-you.mp3", "miss-you.mp3")}
        >
          {t.exampleA}
        </button>
        <button
          type="button"
          className="mm-quiet-link"
          data-shipsite-example
          onClick={() => void loadExample("b", "/examples/new-start.mp3", "new-start.mp3")}
        >
          {t.exampleB}
        </button>
        <p className="mm-example-credit" data-shipsite-example-credit>
          {t.exampleCredit}{" "}
          <a href="https://commons.wikimedia.org/wiki/File:Miss_You_-_PIKASONIC-440600472.mp3" target="_blank" rel="noreferrer">
            {t.exampleCreditSource}
          </a>
        </p>
      </div>

      {overLimit && (
        <UpgradePrompt
          reason="track-minutes"
          title={t.limitTitle}
          body={t.trackPromptBody}
          cta={t.upgradeCta}
        />
      )}
      {monthlyLimitReached && (
        <UpgradePrompt
          reason="monthly-limit"
          title={t.monthlyPromptTitle}
          body={t.monthlyPromptBody}
          cta={t.upgradeCta}
        />
      )}

      <div className="mm-action">
        <button
          type="button"
          data-tool-primary
          data-jtbd-action="blend"
          className="primary-btn mm-primary primary"
          aria-disabled={!ready || working ? "true" : undefined}
          aria-busy={working ? "true" : undefined}
          onClick={primaryClick}
        >
          {working ? t.primaryWorking : ready ? t.primaryReady : t.primaryNotReady}
        </button>
        <p className="mm-freenote">{t.freeNote}</p>
      </div>

      {phase.kind === "working" && (
        <div className="mm-progress" role="status">
          <p className="mm-stage" aria-live="polite">{stageText}</p>
          <div
            className="mm-bar"
            role="progressbar"
            aria-label={t.progressLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(phase.progress * 100)}
          >
            <div className="mm-bar-fill" style={{ width: `${Math.round(phase.progress * 100)}%` }} />
          </div>
        </div>
      )}

      {phase.kind === "error" && (
        <p className="mm-error" role="alert">{phase.message}</p>
      )}

      {result && (
        <div className="mm-result" data-tool-output ref={resultRef}>
          <h3 className="mm-result-title">{t.resultHeading}</h3>
          {tracks.a && tracks.b && (
            <p className="mm-result-summary">
              {tracks.a.name} ({Math.round(tracks.a.bpm)} {t.bpmLabel}, {tracks.a.camelot}) + {tracks.b.name} ({Math.round(tracks.b.bpm)} {t.bpmLabel}, {tracks.b.camelot})
            </p>
          )}
          <div className="mm-wave" aria-hidden="true">
            <canvas ref={canvasRef} />
          </div>
          <audio
            ref={audioRef}
            src={result.url}
            preload="metadata"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onTimeUpdate={(e) => setPosition(e.currentTarget.currentTime)}
          />
          <div className="mm-player">
            <button
              type="button"
              className="mm-play"
              onClick={togglePlay}
              aria-label={playing ? t.pauseAria : t.playAria}
            >
              {playing ? (
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                  <rect x="6" y="5" width="4" height="14" rx="1" />
                  <rect x="14" y="5" width="4" height="14" rx="1" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                  <path d="M8 5.5v13l11-6.5z" />
                </svg>
              )}
            </button>
            <label className="mm-seek">
              <span className="mm-visually-hidden">{t.seekLabel}</span>
              <input
                type="range"
                min={0}
                max={Math.floor(result.duration * 10) / 10}
                step={0.1}
                value={Math.min(position, result.duration)}
                onChange={seek}
              />
            </label>
            <output className="mm-time">
              {fmt(position)} / {fmt(result.duration)}
            </output>
          </div>
          <div className="mm-result-actions">
            <a
              className="primary-btn mm-download"
              href={result.url}
              download="mashup.mp3"
              data-download="mp3"
              data-shipsite-export="mp3"
              onClick={() => track("export", { format: "mp3" })}
            >
              {t.download}
            </a>
            <span className="mm-download-note">{formatMessage(t.downloadNote, { duration: fmt(result.duration) })}</span>
          </div>
          {plan === "free" && (
            <>
              <UpgradePrompt
                reason="export-format"
                title={t.exportOfferTitle}
                body={t.exportPromptBody}
                cta={t.upgradeCta}
              />
              <UpgradePrompt
                reason="saved-projects"
                title={t.savedPromptTitle}
                body={t.savedPromptBody}
                cta={t.upgradeCta}
              />
            </>
          )}
        </div>
      )}
    </section>
  );
}

/** One upgrade prompt in the site's own design system: what the free plan
 * stopped at, what Creator allows instead, and the way out — the pricing
 * page. Payments are not connected (paid plans are coming soon), so the CTA
 * never leaves for a checkout; the paywall_shown event still records that
 * the moment was shown. */
/** How many times each free-limit moment has been shown in this tab, so the
 * paywall_shown event records not only that a prompt appeared but how often
 * that touchpoint was triggered (strat-2026-12-09-954b8c19). */
const paywallShownCounts = new Map<string, number>();

function UpgradePrompt({ title, body, cta, reason }: { title: string; body: string; cta: string; reason: string }) {
  const firedRef = useRef(false);
  useEffect(() => {
    if (firedRef.current) return;
    firedRef.current = true;
    const count = (paywallShownCounts.get(reason) ?? 0) + 1;
    paywallShownCounts.set(reason, count);
    track("paywall_shown", { reason, plan: "free", count });
  }, [reason]);
  return (
    <aside className="mm-upgrade" data-shipsite-paywall={`free:${reason}`}>
      <p className="mm-upgrade-title">{title}</p>
      <p className="mm-upgrade-body">{body}</p>
      <Link className="mm-secondary mm-upgrade-cta" href="/pricing/">
        {cta}
      </Link>
    </aside>
  );
}

function fmt(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
