// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.

/** Every string the site's code uses, in the primary language. */
const primary = {
  // Chrome
  skipToContent: "Skip to content",
  toolName: "Mashup Maker",
  menuOpen: "Open menu",
  menuClose: "Close menu",
  brandTagline: "Mix two songs in your browser",
  footerMadeWith: "Free, no account, no upload step.",

  // Drop decks
  deckA: "Track A",
  deckB: "Track B",
  deckAHint: "The song that carries the mix",
  deckBHint: "The song that joins in",
  dropPrompt: "Drop an audio file here, or choose one",
  changeTrack: "Change song",
  removeTrack: "Remove",
  reading: "Reading the audio…",
  bpmLabel: "BPM",
  keyLabel: "Key",
  detectNote: "Detection looks uncertain for this file — the mix will still land on the beat.",
  errorDecode: "That file would not open as audio. Try an MP3, WAV, M4A, OGG or FLAC.",
  errorTooLarge: "This file is over {limit}. Trim it or pick a smaller one.",

  // Example songs (real CC BY tracks shipped with the site)
  exampleA: "Load an example song for Track A",
  exampleB: "Load an example song for Track B",
  exampleCredit: "Example songs: “Miss You” and “New Start!” by PIKASONIC (soundcloud.com/pika5onic), CC BY 3.0, via",
  exampleCreditSource: "Wikimedia Commons",

  // Primary action
  primaryNotReady: "Add both songs",
  primaryReady: "Blend these two songs",
  primaryWorking: "Blending…",
  freeNote: "Runs in your browser — your songs stay on your device.",

  // Progress stages
  stageBlend: "Matching the tempos and blending…",
  stageEncode: "Encoding the MP3…",
  progressLabel: "Blending progress",

  // Result
  resultHeading: "Your mashup",
  resultEmptyHint: "Pick two songs above, then blend.",
  play: "Play",
  pause: "Pause",
  playAria: "Play the mashup",
  pauseAria: "Pause the mashup",
  seekLabel: "Seek in the mashup",
  download: "Download MP3",
  comingSoon: "Paid plans are coming soon",
  downloadNote: "192 kbps MP3 · {duration}",
  startOver: "Start over",

  // Errors
  errorGeneric: "Something went wrong while blending. Try two different files.",

  // Free-plan limit (moment: limit) — the contract's max_track_minutes
  limitTitle: "That song runs past the free 3-minute limit",

  // Upgrade prompts (the site's own design system) at each free-limit moment.
  // Each states the free limit against the Creator allowance and links to
  // /pricing/ — nothing is sold in the tool; payments are not connected yet.
  upgradeCta: "See Creator pricing",
  trackPromptBody: "Free blends the first 3 minutes of each song. Creator takes songs up to 10 minutes each.",
  monthlyPromptTitle: "That was your 10th free mashup this month",
  monthlyPromptBody: "The free plan makes 10 mashups a month. Creator makes 60, with songs up to 10 minutes and MP3 320 kbps export.",
  exportPromptBody: "Free exports MP3 192 kbps. Creator exports MP3 320 kbps, takes songs up to 10 minutes and saves 20 projects.",
  savedPromptTitle: "Free keeps 0 saved projects",
  savedPromptBody: "Creator saves 20 projects, so you can re-open a finished mashup and keep working on it.",

  // Export moment (the contract's export paywall, beside the download)
  exportOfferTitle: "Your mashup is done — hear it in 320 kbps",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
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
