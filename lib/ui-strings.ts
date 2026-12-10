// Mashup Maker — words the tool's own code writes for the visitor, by key.
// A client component never hard-codes these; the page passes uiStringsFor(lang).

export type UiStrings = {
  mixTitle: string;
  trackALabel: string;
  trackAHint: string;
  trackBLabel: string;
  trackBHint: string;
  chooseFile: string;
  chosen: (name: string, seconds: number) => string;
  analyzing: string;
  crossfadeLabel: string;
  crossfadeUnit: string;
  startReady: string;
  startNotReady: string;
  workingTitle: string;
  workingDetail: (step: string) => string;
  errorTitle: string;
  notAudioFile: string;
  badFileDetail: string;
  retryLabel: string;
  resultTitle: string;
  downloadLabel: string;
  playLabel: string;
  pauseLabel: string;
  detectedBpm: (bpm: string) => string;
  detectedKey: (key: string, camelot: string) => string;
  resultDuration: (seconds: string) => string;
  crossfadeChanged: (seconds: string) => string;
  waveAlt: string;
  paywallWait: string;
  paywallWaitCta: string;
  faqHeading: string;
  contactSend: string;
  contactSending: string;
  contactSentOk: string;
  contactSentError: string;
};

export const en: UiStrings = {
  mixTitle: "The mixer",
  trackALabel: "Track A — the song that plays first",
  trackAHint: "MP3, WAV, M4A or FLAC",
  trackBLabel: "Track B — the song you fade into",
  trackBHint: "MP3, WAV, M4A or FLAC",
  chooseFile: "Choose file",
  chosen: (name, seconds) => `${name} · ${seconds}`,
  analyzing: "Reading the track…",
  crossfadeLabel: "Crossfade length",
  crossfadeUnit: "s",
  startReady: "Blend these two songs",
  startNotReady: "Add both songs",
  workingTitle: "Mixing your mashup",
  workingDetail: (step) => step,
  errorTitle: "That file won't mix",
  notAudioFile: "not an audio file",
  badFileDetail: "One of the files you chose is not an audio file. Pick an MP3, WAV, M4A or FLAC and try again.",
  retryLabel: "Start over",
  resultTitle: "Your mashup is ready",
  downloadLabel: "Download mashup",
  playLabel: "Play mashup",
  pauseLabel: "Pause mashup",
  detectedBpm: (bpm) => `${bpm} BPM`,
  detectedKey: (key, camelot) => `${key} · ${camelot}`,
  resultDuration: (seconds) => `${seconds} long`,
  crossfadeChanged: (seconds) => `Crossfade set to ${seconds} s — adjust and the mix updates when you run it again.`,
  waveAlt: "Waveform of the finished mashup",
  paywallWait: "In a hurry? A cloud render on Pro does this mix on the server instead of your device.",
  paywallWaitCta: "See cloud renders",
  faqHeading: "Questions",
  contactSend: "Send message",
  contactSending: "Sending…",
  contactSentOk: "Message stored — we reply by email.",
  contactSentError: "The message could not be stored. Try again in a moment.",
};

export const LANGS: Record<string, UiStrings> = { en };

export function uiStringsFor(language: string): UiStrings {
  return LANGS[language?.slice(0, 2) ?? "en"] ?? en;
}
