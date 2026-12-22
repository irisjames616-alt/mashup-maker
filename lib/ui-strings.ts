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
  contactLink: "Contact",
  gotTwoSongs: "Got two songs in mind?",
  seePricing: "See pricing",
  questionsHeading: "Questions",
  lastUpdated: "Last updated",
  footerMadeWith: "Free, no account, no upload step.",

  // Drop decks
  deckA: "Track A",
  deckB: "Track B",
  deckAHint: "The song that carries the mix",
  deckBHint: "The song that joins in",
  chooseFile: "Choose file",
  dropHint: "or drop an audio file here",
  changeTrack: "Change song",
  removeTrack: "Remove",
  reading: "Reading the audio…",
  bpmLabel: "BPM",
  keyLabel: "Key",
  detectNote: "Detection looks uncertain for this file — the mix will still land on the beat.",
  errorDecode: "That file would not open as audio. Try an MP3 or WAV file — M4A, OGG and FLAC also work.",
  errorTooLarge: "This file is over {limit}. Trim it or pick a smaller one.",

  // Example songs (real CC BY tracks shipped with the site)
  exampleA: "Load an example song for Track A",
  exampleB: "Load an example song for Track B",
  exampleCredit: "“Miss You” & “New Start!” by PIKASONIC, CC BY 3.0 —",
  exampleCreditSource: "Wikimedia Commons",
  moreOptions: "More options",

  // Primary action
  primaryNotReady: "Add both songs",
  primaryReady: "Blend these two songs",
  primaryWorking: "Blending…",
  freeNote: "Your songs stay on your device.",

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
  tierRecommended: "Recommended",
  startFree: "Start mixing free",
  downloadNote: "192 kbps MP3 · {duration}",
  startOver: "Start over",

  // Errors
  errorGeneric: "Something went wrong while blending. Try two different files.",

  // Free-plan limit (moment: limit) — the contract's max_track_minutes
  limitTitle: "That song runs past the free 3-minute limit",

  // Free-limit moments (the standard paywall cards, offer = the contract's
  // entry offer: 20 Renders, $6 one-time, the cheapest paid way in).
  offerCta: "Get 20 cloud renders — $6",
  offerTerms: "One-time pack of 20 renders. No subscription.",
  offerBullet1: "20 cloud renders on our server — each mashup ready in about 15 seconds",
  offerBullet2: "No rendering load on your device or battery",
  offerCompare: "Pro $9/mo does 40 renders a month, 10-minute songs and WAV",
  planFreeLabel: "Free",
  planProLabel: "Pro — $9/mo",
  trackPromptBody: "Free blends the first 3 minutes of each song. A cloud render handles longer songs.",
  monthlyPromptTitle: "That was your 10th free mashup this month",
  monthlyPromptBody: "Free exports 10 mashups a month; Pro does 40 cloud renders a month.",
  exportPromptBody: "Free exports standard MP3 from your device. A cloud render finishes the job in about 15 seconds.",
  cloudFreeLabel: "On your device",
  cloudPaidLabel: "Cloud render",

  // Export moment (the contract's export paywall, beside the download)
  exportOfferTitle: "Your mashup is done — go cloud for longer songs and WAV",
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
