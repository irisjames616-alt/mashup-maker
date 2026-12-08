"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { detect, mixTracks, bufToWav, bufToMp3, FREE_TRACK_SECONDS } from "@/lib/mashup";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";

type SlotId = "fa" | "fb";

type SlotState = {
  file: File | null;
  status: "empty" | "reading" | "done" | "error";
  bpm?: number;
  key?: string;
  seconds?: number;
  error?: string;
};

const EMPTY: SlotState = { file: null, status: "empty" };

function decode(file: File, ctx: AudioContext): Promise<AudioBuffer> {
  return file.arrayBuffer().then((bytes) => ctx.decodeAudioData(bytes));
}

function AudioContext0(): AudioContext {
  const w = window as unknown as { AudioContext: typeof AudioContext };
  return new w.AudioContext();
}

export default function MashupMakerTool({ strings: t }: { strings: UiStrings }) {
  const toolRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [slots, setSlots] = useState<Record<SlotId, SlotState>>({ fa: EMPTY, fb: EMPTY });
  const [phase, setPhase] = useState<"idle" | "working" | "success" | "error">("idle");
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");
  const [resultUrl, setResultUrl] = useState("");
  const [resultSeconds, setResultSeconds] = useState(0);
  const [dragOver, setDragOver] = useState<SlotId | null>(null);
  const inputsRef = useRef<Record<SlotId, HTMLInputElement | null>>({ fa: null, fb: null });
  const prevUrlRef = useRef<string>("");
  const mixBufRef = useRef<AudioBuffer | null>(null);
  const mp3UrlRef = useRef<string>("");
  const [mp3Url, setMp3Url] = useState("");
  const [mp3Busy, setMp3Busy] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/entitlements")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { exports_remaining?: number } | null) => {
        if (d && typeof d.exports_remaining === "number") setRemaining(d.exports_remaining);
      })
      .catch(() => {});
  }, []);

  const limitHit = remaining !== null && remaining <= 0;

  const meterExport = () => {
    void fetch("/api/exports", { method: "POST" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { exports_remaining?: number; allowed?: boolean } | null) => {
        if (d && typeof d.exports_remaining === "number") setRemaining(d.exports_remaining);
        else if (d && d.allowed === false) setRemaining(0);
      })
      .catch(() => {});
  };

  useEffect(() => () => { if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current); }, []);

  const readSlot = useCallback(async (id: SlotId, file: File) => {
    const isAudio = /^audio\//.test(file.type) || /\.(mp3|wav|m4a|flac|ogg|aac)$/i.test(file.name);
    if (!isAudio) {
      setSlots((s) => ({ ...s, [id]: { file: null, status: "error", error: t.fileNotAudio } }));
      return;
    }
    if (file.size > 60 * 1024 * 1024) {
      setSlots((s) => ({ ...s, [id]: { file: null, status: "error", error: formatMessage(t.fileTooLarge, { limit: "60 MB" }) } }));
      return;
    }
    setSlots((s) => ({ ...s, [id]: { file, status: "reading" } }));
    setPhase((p) => (p === "idle" ? "idle" : p));
    let ctx: AudioContext | null = null;
    try {
      ctx = AudioContext0();
      const buffer = await decode(file, ctx);
      const det = detect(buffer);
      setSlots((s) => ({ ...s, [id]: { file, status: "done", bpm: det.bpm, key: det.key, seconds: Math.round(buffer.duration) } }));
    } catch {
      setSlots((s) => ({ ...s, [id]: { file: null, status: "error", error: t.decodeFailed } }));
    } finally {
      ctx?.close();
    }
  }, [t]);

  const pickFile = (id: SlotId) => inputsRef.current[id]?.click();

  const loadExample = async () => {
    setPhase("idle");
    const names: [SlotId, string][] = [
      ["fa", "/examples/pikasonic-miss-you.mp3"],
      ["fb", "/examples/pikasonic-new-start.mp3"],
    ];
    for (const [id, url] of names) {
      try {
        const r = await fetch(url);
        const buf = await r.arrayBuffer();
        await readSlot(id, new File([buf], url.split("/").pop() ?? "example.mp3", { type: "audio/mpeg" }));
      } catch { /* leave the slot empty */ }
    }
  };


  const onFileChange = (id: SlotId, files: FileList | null) => {
    if (files && files[0]) readSlot(id, files[0]);
  };

  const onDrop = (id: SlotId, e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(null);
    const file = e.dataTransfer.files?.[0];
    if (file) readSlot(id, file);
  };

  const bothReady = slots.fa.status === "done" && slots.fb.status === "done";
  const longTrack = [slots.fa, slots.fb].some((s) => (s.seconds ?? 0) > FREE_TRACK_SECONDS);

  const mix = useCallback(async () => {
    if (!bothReady || !slots.fa.file || !slots.fb.file) {
      const firstEmpty: SlotId | null = slots.fa.status !== "done" ? "fa" : slots.fb.status !== "done" ? "fb" : null;
      if (firstEmpty) inputsRef.current[firstEmpty]?.click();
      return;
    }
    setPhase("working");
    setError("");
    setProgress(0.05);
    setStage(t.progressDetect);
    let ctx: AudioContext | null = null;
    try {
      ctx = AudioContext0();
      setProgress(0.25);
      const [a, b] = await Promise.all([
        decode(slots.fa.file, ctx),
        decode(slots.fb.file, ctx),
      ]);
      setStage(t.progressRender);
      setProgress(0.45);
      await new Promise((r) => setTimeout(r, 30));
      const { buffer } = await mixTracks(a, b, {
        bpmA: slots.fa.bpm ?? 120,
        bpmB: slots.fb.bpm ?? slots.fa.bpm ?? 120,
        crossBeats: 16,
        trimSeconds: 90,
      });
      setProgress(0.9);
      setStage(t.progressRender);
      const blob = bufToWav(buffer);
      mixBufRef.current = buffer;
      if (mp3UrlRef.current) URL.revokeObjectURL(mp3UrlRef.current);
      mp3UrlRef.current = "";
      setMp3Url("");
      setProgress(1);
      if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
      const url = URL.createObjectURL(blob);
      prevUrlRef.current = url;
      setResultUrl(url);
      setResultSeconds(Math.round(buffer.duration));
      setPhase("success");
      // Encode the MP3 in the background now, so the download is ready the
      // moment the visitor clicks it instead of a long encode on the click.
      void getMp3();
      if (toolRef.current) toolRef.current.dataset.state = "success";
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
    } catch (err) {
      setPhase("error");
      setError(err instanceof Error ? err.message : t.mixFailed);
      if (toolRef.current) toolRef.current.dataset.state = "error";
    } finally {
      ctx?.close();
    }
  }, [bothReady, slots.fa, slots.fb, t]);

  const getMp3 = async () => {
    const buf = mixBufRef.current;
    if (!buf || mp3Busy || mp3Url) return;
    setMp3Busy(true);
    try {
      const blob = await bufToMp3(buf, 192);
      const url = URL.createObjectURL(blob);
      mp3UrlRef.current = url;
      setMp3Url(url);
    } finally {
      setMp3Busy(false);
    }
  };

  const removeSlot = (id: SlotId) => {
    setSlots((s) => ({ ...s, [id]: EMPTY }));
    if (inputsRef.current[id]) inputsRef.current[id]!.value = "";
  };

  const busy = phase === "working";
  const [playing, setPlaying] = useState(false);

  // A visitor who drops both songs in has given the tool everything it needs:
  // start the mix on its own instead of waiting for a second click.
  useEffect(() => {
    if (bothReady && phase === "idle") void mix();
  }, [bothReady, phase, mix]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) { el.play(); } else { el.pause(); }
  };

  return (
    <div ref={toolRef} data-tool="mashup-maker" data-capability="mashup-maker" data-operation="mix-two-songs" data-state={phase} className="mm-tool">
      <div className="mm-slots">
        {(["fa", "fb"] as SlotId[]).map((id, i) => {
          const slot = slots[id];
          return (
            <div
              key={id}
              className={`mm-slot${slot.status === "done" ? "" : ""}${dragOver === id ? " mm-dragover" : ""}`}
              data-song-slot={id}
              data-filled={slot.status === "done" || slot.status === "reading" ? "true" : "false"}
              onDragOver={(e) => { e.preventDefault(); setDragOver(id); }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(e) => onDrop(id, e)}
            >
              <span className="mm-slot-label">{i === 0 ? t.slotFaLabel : t.slotFbLabel}</span>
              <p className="mm-slot-hint">{t.slotHint}</p>
              <div className="mm-slot-actions">
                <input
                  ref={(el) => { inputsRef.current[id] = el; }}
                  data-tool-input={id}
                  type="file"
                  accept="audio/*,.mp3,.wav,.m4a,.flac"
                  onChange={(e) => onFileChange(id, e.target.files)}
                  aria-label={i === 0 ? t.slotFaLabel : t.slotFbLabel}
                />
                {slot.file ? (
                  <span className="mm-slot-file-name">{slot.file.name}</span>
                ) : (
                  <span className="mm-slot-file-name">{t.dropHere}</span>
                )}
              </div>
              {slot.status === "reading" ? <p className="mm-slot-status">{t.readingFile}</p> : null}
              {slot.status === "error" ? <p className="mm-slot-status" role="alert">{slot.error}</p> : null}
              {slot.status === "done" ? (
                <div className="mm-slot-readout">
                  <span className="mm-chip">{slot.bpm} BPM</span>
                  <span className="mm-chip">{slot.key}</span>
                  <span className="mm-chip">{slot.seconds} s</span>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="mm-example">
        <button type="button" className="mm-example-btn" data-shipsite-example onClick={() => void loadExample()}>
          {t.tryExample}
        </button>
        <span className="mm-example-credit" data-shipsite-example-credit>
          {t.exampleCredit}
          <a href={t.exampleCreditHref} target="_blank" rel="noreferrer">{t.exampleCreditSource}</a>
        </span>
      </div>

      <div className="mm-mix-row">
        <button
          type="button"
          className="mm-btn mm-btn-primary"
          data-tool-primary
          aria-disabled={busy || !bothReady ? "true" : undefined}
          aria-busy={busy ? "true" : undefined}
          onClick={mix}
        >
          {busy ? t.mixWorking : bothReady ? t.mixReady : t.mixNotReady}
        </button>
        <p className="mm-privacy-line">
          <span aria-hidden="true">🔒</span> {t.privacyLine} {t.freeLine}
        </p>
        {longTrack ? (
          <p className="mm-slot-status">
            {formatMessage(t.longTrackNote, { seconds: FREE_TRACK_SECONDS })}
          </p>
        ) : null}
      </div>

      {busy || progress > 0 ? (
        <div className="mm-progress" role="status">
          <div
            className="mm-progress-track"
            role="progressbar"
            aria-valuenow={Math.round(progress * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="mm-progress-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <p className="mm-progress-label">{stage}</p>
        </div>
      ) : null}

      {phase === "error" ? <div className="mm-error" role="alert">{error || t.mixFailed}</div> : null}

      {phase === "success" && resultUrl ? (
        <div ref={resultRef} className="mm-result" data-tool-output="mashup">
          <h3>{t.resultTitle}</h3>
          <p className="mm-result-hint">{t.resultHint}</p>
          <div className="mm-result-playrow">
            <button
              type="button"
              className="mm-btn mm-btn-secondary"
              data-mashup-play
              aria-pressed={playing ? "true" : "false"}
              onClick={togglePlay}
            >
              {playing ? t.pauseLabel : t.playLabel}<span aria-hidden="true">{playing ? " ⏸" : " ▶"}</span>
            </button>
            <audio ref={audioRef} controls src={resultUrl} aria-label={t.playPause} data-mashup-audio onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
          </div>
          <div className="mm-result-downloads">
            <a className="mm-result-download" href={resultUrl} download="mashup.wav"
              onClick={(e) => {
                if (limitHit) {
                  e.preventDefault();
                  return;
                }
                meterExport();
              }}
            >
              {t.downloadMix}
            </a>
            <a
              className="mm-result-download mm-result-download-mp3"
              href={mp3Url || undefined}
              download="mashup.mp3"
              aria-busy={mp3Busy ? "true" : undefined}
              onClick={(e) => {
                if (limitHit) {
                  e.preventDefault();
                  return;
                }
                if (!mp3Url) {
                  e.preventDefault();
                  void getMp3();
                } else {
                  meterExport();
                }
              }}
            >
              {mp3Busy ? t.exportMp3Busy : t.exportMp3}
            </a>
            <span className="mm-result-duration">
              {formatMessage(t.durationFormat, { seconds: resultSeconds })}
            </span>
          </div>
          {limitHit ? (
            <div className="mm-limit-note">
              <p role="alert">{t.exportLimitNote}</p>
              <a className="mm-limit-link" href="/pricing/">{t.pricingLink}</a>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
