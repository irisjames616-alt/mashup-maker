// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.

/** Every string the site's code uses, in the primary language. */
const primary = {
  skipToContent: "Skip to content",
  homeLink: "Mashup Maker home",
  openMenu: "Open menu",
  closeMenu: "Close menu",
  slotFaLabel: "Song A — the beat",
  slotFbLabel: "Song B — the vocal or melody",
  slotHint: "MP3, WAV, M4A or FLAC",
  chooseFile: "Choose file",
  replaceFile: "Replace",
  dropHere: "Drop the file here",
  readingFile: "Reading tempo and key…",
  removeFile: "Remove",
  fileTooLarge: "That file is over {limit}. Trim it or pick a smaller one.",
  fileNotAudio: "That is not an audio file. Pick an MP3, WAV, M4A or FLAC file.",
  decodeFailed: "This file could not be decoded. Try a different export of the song.",
  mixNotReady: "Add both songs",
  mixReady: "Mix the mashup",
  mixWorking: "Mixing…",
  mixFailed: "The mix failed. Try again, or write to us through the contact page.",
  progressDetect: "Reading each song's tempo and key",
  progressRender: "Rendering the beat-matched mix",
  resultTitle: "Your mashup",
  resultHint: "Play it here, then download the finished file.",
  downloadMix: "Download mix (WAV)",
  exportMp3: "Download mix (MP3, 192 kbps)",
  exportMp3Busy: "Preparing MP3…",
  playPause: "Play or pause the mashup",
  playLabel: "Play",
  pauseLabel: "Pause",
  crossfadeLabel: "Crossfade length",
  beatsUnit: "beats",
  privacyLine: "Both songs are mixed on your device — nothing is uploaded.",
  freeLine: "Free plan: ten mixes a month, no sign-up, no watermark.",
  exportLimitNote: "You've used your ten free mixes this month. Creator gives sixty a month and 10-minute tracks.",
  pricingLink: "See plans",
  resultEmptyHint: "Your mashup will appear here — no placeholder, no demo.",
  longTrackNote: "One of the tracks runs past {seconds} seconds — the mix includes all of it, it just renders for longer.",
  detected: "Detected",
  bpmFormat: "{bpm} BPM",
  durationFormat: "{seconds} s",
  footerNote: "Mashup Maker is an independent site. Your audio never leaves your browser.",
  footerHeading: "Mashup Maker",
  primaryCta: "Mix two songs now",
  contactFormHeading: "Write to us",
  faqHeading: "Frequently asked questions",
  contactEmailLabel: "Your email (for the reply)",
  contactMessageLabel: "Your message",
  contactSend: "Send message",
  contactSending: "Sending…",
  contactStored: "Thanks — your message is stored. We reply by email.",
  contactFailed: "The message could not be sent. Try again in a moment.",
  contactLink: "Contact",
  retry: "Try again",
  tryExample: "Try an example mix (two free songs)",
  exampleCredit: "\"Miss You\" and \"New Start!\" by PIKASONIC (CC BY 3.0), via ",
  exampleCreditSource: "Wikimedia Commons",
  exampleCreditHref: "https://commons.wikimedia.org/wiki/File:Miss_You_-_PIKASONIC-440600472.mp3",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code. */
const translations: Record<string, Partial<UiStrings>> = {};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
