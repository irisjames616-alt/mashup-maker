// Mashup Maker end-to-end check on the deployed site.
// Runs the tool's real job with the platform's real fixture songs FIRST,
// then every control, both downloads, phone width without WebGPU, and a
// WebKit pass. Prints one VERIFY_LIVE line; exit 0 only when all passed.
import { chromium, webkit } from "playwright";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const URL_ = process.env.SHIPSITE_URL;
const BROWSER = process.env.SHIPSITE_BROWSER || "chromium";
const manifest = JSON.parse(readFileSync(process.env.SHIPSITE_FIXTURES, "utf8"));
const dir = manifest.dir;
const fa = manifest.fixtures[manifest.assignments.find((a) => a.input === "fa").fixture];
const fb = manifest.fixtures[manifest.assignments.find((a) => a.input === "fb").fixture];

const controls = [];
const downloads = [];
const realInput = [];
const realNotes = [];
let realSeconds = 0;
const overflow = [];
let consoleErrors = [];
let failedRequests = [];
let ok = true;

function note(list, name, cond, detail) {
  list.push({ name, ok: !!cond, detail: String(detail).slice(0, 160) });
  if (!cond) ok = false;
}

async function watch(page) {
  page.on("console", (m) => {
    const t = m.text();
    if (m.type() === "error" && !t.includes("Report Only") && !t.includes("report-only")) consoleErrors.push(t.slice(0, 200));
  });
  page.on("requestfailed", (r) => {
    if (!r.url().startsWith(new URL(URL_).origin)) return;
    const f = r.failure()?.errorText;
    // A document navigation the script itself replaces (or a prefetch the
    // client cancels) is not a site failure; real network errors still count.
    if (f === "net::ERR_ABORTED" && (r.resourceType() === "document" || r.resourceType() === "prefetch")) return;
    failedRequests.push(`${r.url()} ${f}`.slice(0, 200));
  });
  page.on("response", (r) => {
    if (r.url().startsWith(new URL(URL_).origin) && r.status() >= 400) failedRequests.push(`${r.url()} -> ${r.status()}`.slice(0, 200));
  });
}

async function checkOverflow(page, label) {
  const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  if (w.sw > w.iw + 1) {
    overflow.push(`${label}: scrollWidth ${w.sw} > viewport ${w.iw}`);
    ok = false;
  }
}

async function saveDownload(page, selector, name, magic, waitForHrefMs) {
  // The MP3 link's href is set once the background encode finishes; wait for it.
  if (waitForHrefMs) {
    await page.waitForFunction((s) => !!document.querySelector(s)?.getAttribute("href"), selector, { timeout: waitForHrefMs });
  }
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 120000 }), page.click(selector)]);
  const path = await dl.path();
  const head = readFileSync(path).subarray(0, 4);
  const magicOk = typeof magic === "function" ? magic(head) : magic.every((b, i) => head[i] === b);
  downloads.push({ name, ok: magicOk && dl.path() !== null, type: typeof magic === "function" ? "mp3" : magic.join(","), bytes: head.length && readFileSync(path).length });
  if (!magicOk) ok = false;
  return readFileSync(path).length;
}

async function runJob(page, label) {
  await page.goto(URL_, { waitUntil: "networkidle" });
  await checkOverflow(page, `${label} loaded`);
  // inputs + primary on first screen at desktop
  await page.setInputFiles('[data-tool-input="fa"]', join(process.cwd(), dir, fa.file));
  await page.setInputFiles('[data-tool-input="fb"]', join(process.cwd(), dir, fb.file));
  // BPM/key readouts appear per slot
  await page.waitForSelector('[data-song-slot="fa"][data-filled="true"] .mm-chip', { timeout: 180000 });
  await page.waitForSelector('[data-song-slot="fb"][data-filled="true"] .mm-chip', { timeout: 180000 });
  const faChips = await page.$$eval('[data-song-slot="fa"] .mm-chip', (els) => els.map((e) => e.textContent));
  const fbChips = await page.$$eval('[data-song-slot="fb"] .mm-chip', (els) => els.map((e) => e.textContent));
  const faText = faChips.join(" ");
  const fbText = fbChips.join(" ");
  const bpmFa = Number((faText.match(/(\d+)\s*BPM/i) || [])[1]);
  const bpmFb = Number((fbText.match(/(\d+)\s*BPM/i) || [])[1]);
  const truthFa = fa.truth?.bpm;
  const truthFb = fb.truth?.bpm;
  const near = (a, t) => !t || Math.abs(a - t) <= 2 || Math.abs(a - t / 2) <= 2 || Math.abs(a - t * 2) <= 2;
  note(realNotes, `${label} tempo fa`, near(bpmFa, truthFa), `fa ${bpmFa} BPM (truth ${truthFa ?? "?"})`);
  note(realNotes, `${label} tempo fb`, near(bpmFb, truthFb), `fb ${bpmFb} BPM (truth ${truthFb ?? "?"})`);
  note(realNotes, `${label} key shown`, /major|minor/i.test(faText + fbText), faText.slice(0, 60));

  const t0 = Date.now();
  await page.click('[data-tool-primary]');
  await page.waitForSelector('[data-tool-output="mashup"]', { timeout: 480000 });
  const seconds = Math.round((Date.now() - t0) / 1000);
  if (label === "real") realSeconds = seconds;
  note(realNotes, `${label} mix finished`, true, `${seconds}s, output visible`);
  const dur = await page.textContent(".mm-result-duration");
  note(realNotes, `${label} duration shown`, /\d/.test(dur || ""), dur || "");

  // play then pause: button toggles label/aria-pressed and audio time moves
  const playBtn = page.locator("[data-mashup-play]");
  const audio = page.locator("[data-mashup-audio]");
  await playBtn.click();
  await page.waitForTimeout(700);
  const playing = await audio.evaluate((a) => !a.paused && a.currentTime > 0);
  const pauseLabel = await playBtn.textContent();
  await playBtn.click();
  await page.waitForTimeout(400);
  const paused = await audio.evaluate((a) => a.paused);
  const playLabel = await playBtn.textContent();
  note(controls, "play/pause toggle", playing && paused && pauseLabel !== playLabel, `played=${playing} paused=${paused} labels=${pauseLabel.trim()}/${playLabel.trim()}`);
  // seek via the audio element's controls
  const seek = await audio.evaluate((a) => { a.currentTime = Math.min(5, a.duration / 2); return a.currentTime; });
  note(controls, "seek", seek >= 4, `currentTime=${seek}`);

  const wavBytes = await saveDownload(page, 'a[download="mashup.wav"]', "wav", [0x52, 0x49, 0x46, 0x46]);
  const mp3Bytes = await saveDownload(page, 'a[download="mashup.mp3"]', "mp3",
    (h) => h[0] === 0xff || h.toString("ascii", 0, 3) === "ID3", 180000);
  note(downloads, "wav size", wavBytes > 100000, `${wavBytes} bytes`);
  note(downloads, "mp3 size", mp3Bytes > 100000, `${mp3Bytes} bytes`);
  await checkOverflow(page, `${label} after run`);
  return { seconds };
}

if (BROWSER === "chromium") {
  const browser = await chromium.launch();
  // 1. Real fixtures, desktop.
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await watch(page);
  const r = await runJob(page, "real");
  realNotes[0].detail = `${realNotes[0].detail} | mix ${r.seconds}s`;
  // first-screen: inputs and primary visible without scrolling at 1440x900
  const first = await page.evaluate(() => {
    const b = (s) => document.querySelector(s)?.getBoundingClientRect();
    const input = b('[data-tool-input="fa"]');
    const primary = b("[data-tool-primary]");
    return { inputBottom: input?.bottom, primaryBottom: primary?.bottom, vh: window.innerHeight };
  });
  note(controls, "first screen holds tool", first.inputBottom <= first.vh && first.primaryBottom <= first.vh, JSON.stringify(first));
  await page.close(); await ctx.close();

  // 2. Phone width without WebGPU: same real job.
  const ph = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ph.addInitScript(() => { delete Navigator.prototype.gpu; });
  const ppage = await ph.newPage();
  await watch(ppage);
  await runJob(ppage, "phone");
  await ppage.close(); await ph.close();
  await browser.close();
} else {
  const browser = await webkit.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await watch(page);
  await runJob(page, "webkit");
  await browser.close();
}

realInput.push({
  tool: "mashup-maker",
  fixtures: ["song-come-up-for-air", "song-love-will-open-your-heart"],
  ok: realNotes.length > 0 && realNotes.every((n) => n.ok),
  finished: true,
  seconds: realSeconds,
  detail: realNotes.map((n) => `${n.name}: ${n.detail}`).join(" | ").slice(0, 400),
});
console.log(
  "VERIFY_LIVE " +
    JSON.stringify({
      controls,
      downloads,
      realInput,
      overflow,
      consoleErrors: consoleErrors.slice(0, 10),
      failedRequests: failedRequests.slice(0, 10),
    })
);
process.exit(ok ? 0 : 1);
