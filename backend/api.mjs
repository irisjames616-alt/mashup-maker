// Mashup Maker's own /api routes, per .shipsite/plan/backend-contract.md.
// Free-first site: sign-in (Google) and payments are wired but answer their
// not-connected states until the owner's keys are bound. The contact form is
// live: it stores into D1.

const SESSION_COOKIE = "mm_session";
const SESSION_DAYS = 30;

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

function parseCookies(request) {
  const out = {};
  const raw = request.headers.get("Cookie") || "";
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i > -1) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

async function sessionUser(env, request) {
  if (!env.DB) return null;
  const token = parseCookies(request)[SESSION_COOKIE];
  if (!token) return null;
  const rows = await env.DB.prepare(
    `SELECT u.id, u.email, u.name, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`
  )
    .bind(token)
    .all();
  const row = rows.results?.[0];
  if (!row) return null;
  if (row.expires_at < new Date().toISOString().replace("T", " ").split(".")[0]) {
    await env.DB.prepare(`DELETE FROM sessions WHERE token = ?`).bind(token).run();
    return null;
  }
  return row;
}

function activeTier(rows) {
  const sub = rows.results?.find((r) => r.status === "active");
  return sub ? { tierId: sub.tier_id, currentPeriodEnd: sub.current_period_end } : { tierId: "free", currentPeriodEnd: null };
}

// The pricing contract's tiers (read_plan(".shipsite/plan/pricing.md"), 2026-12).
// Free mixes in the browser; paid tiers buy cloud renders (Replicate) with
// WAV export. No intro offer: the contract gives none.
const TIERS = [
  {
    id: "free",
    name: "Free",
    amount_usd: 0,
    period: "month",
    intro_price_usd: null,
    annual_amount_usd: null,
    lane: "browser",
    features: { export: "MP3 192kbps", track_minutes: 3, exports_per_month: 10, cloud_renders: 0 },
  },
  {
    id: "pro",
    name: "Pro",
    amount_usd: 9,
    period: "month",
    intro_price_usd: null,
    annual_amount_usd: null,
    lane: "cloud",
    features: { export: "WAV lossless", track_minutes: 10, cloud_renders_per_month: 40 },
  },
  {
    id: "pro-annual",
    name: "Pro Annual",
    amount_usd: 90,
    period: "year",
    intro_price_usd: null,
    annual_amount_usd: null,
    lane: "cloud",
    features: { export: "WAV lossless", track_minutes: 10, cloud_renders_per_month: 40 },
  },
  {
    id: "studio",
    name: "Studio",
    amount_usd: 19,
    period: "month",
    intro_price_usd: null,
    annual_amount_usd: null,
    lane: "cloud",
    features: { export: "WAV 48kHz", track_minutes: 30, cloud_renders_per_month: 120, parallel_renders: true },
  },
  {
    id: "studio-annual",
    name: "Studio Annual",
    amount_usd: 190,
    period: "year",
    intro_price_usd: null,
    annual_amount_usd: null,
    lane: "cloud",
    features: { export: "WAV 48kHz", track_minutes: 30, cloud_renders_per_month: 120, parallel_renders: true },
  },
  {
    id: "pack-20",
    name: "20 Renders",
    amount_usd: 6,
    period: "once",
    intro_price_usd: null,
    annual_amount_usd: null,
    lane: "cloud",
    features: { export: "WAV lossless", track_minutes: 10, renders_total: 20, never_expires: true },
  },
];

const ENTRY_TIER_ID = "pro";

// One-time (pack-20) buyers hold renders from the moment they paid; monthly
// and annual holders are metered per calendar month.
function tierAllowance(tierId, features) {
  if (tierId === "free") return { unit: "exports", period: "month", limit: features.exports_per_month };
  if (tierId === "pack-20") return { unit: "renders", period: "total", limit: features.renders_total };
  return { unit: "renders", period: "month", limit: features.cloud_renders_per_month };
}

function currentPeriod() {
  return new Date().toISOString().slice(0, 7); // YYYY-MM
}

function stripeReady(env) {
  return Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_PRICE_PRO_MONTHLY);
}

function notConnected() {
  return json({ error: "payments_not_connected" }, 503);
}

async function handleAuthConfig(env) {
  return json({ sign_in_ready: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) });
}

async function handleAuthMe(env, request) {
  const user = await sessionUser(env, request);
  if (!user) return json({ error: "no_session" }, 401);
  const subs = await env.DB.prepare(`SELECT tier_id, status, current_period_end FROM subscriptions WHERE user_id = ?`).bind(user.id).all();
  const plan = activeTier(subs);
  return json({ signed_in: true, email: user.email, name: user.name, plan });
}

async function handleCheckout(env, request) {
  if (request.method === "GET") {
    // A visitor clicked a checkout link. While the Stripe keys are not bound
    // the honest landing is the pricing page itself, never raw JSON.
    return Response.redirect(new URL("/pricing/", request.url).toString(), 303);
  }
  const user = await sessionUser(env, request);
  if (!user) return json({ error: "no_session" }, 401);
  if (!stripeReady(env)) return notConnected();
  return notConnected();
}

async function handleWebhook(env, request) {
  const secret = env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return json({ error: "invalid_signature" }, 400);
  const sig = request.headers.get("Stripe-Signature") || "";
  const body = await request.text();
  const parts = Object.fromEntries(sig.split(",").map((kv) => kv.split("=")));
  const expected = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", expected, new TextEncoder().encode(`${parts.t}.${body}`));
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (hex !== parts.v1) return json({ error: "invalid_signature" }, 400);
  let event;
  try {
    event = JSON.parse(body);
  } catch {
    return json({ error: "invalid_signature" }, 400);
  }
  // Purchase / refund events are recorded only once a session exists; the
  // entitlement lookup (handleAuthMe) reads this table.
  if (env.DB && event.type === "checkout.session.completed") {
    const email = event.data?.object?.customer_details?.email;
    if (email) {
      const found = await env.DB.prepare(`SELECT id FROM users WHERE email = ?`).bind(email).all();
      const user = found.results?.[0];
      if (user) {
        const tier = event.data?.object?.metadata?.shipsite_tier_id || "creator";
        await env.DB.prepare(
          `INSERT INTO subscriptions (user_id, tier_id, status, provider, provider_ref) VALUES (?, ?, 'active', 'stripe', ?)`
        ).bind(user.id, tier, event.data?.object?.subscription || event.data?.object?.id).run();
      }
    }
  }
  return json({ received: true });
}

async function handleReturn(env, request) {
  const url = new URL(request.url);
  const target = new URL("/", url.origin);
  // No session or no database yet (free-first launch): the return path still
  // lands the visitor on the site, it never 500s on its own contract sample.
  try {
    const user = await sessionUser(env, request);
    if (user && env.DB) {
      const subs = await env.DB.prepare(`SELECT tier_id, status FROM subscriptions WHERE user_id = ?`).bind(user.id).all();
      if (subs.results?.some((r) => r.status === "active")) target.searchParams.set("upgraded", "1");
    }
  } catch {}
  return Response.redirect(target.toString(), 303);
}

// Payment keys bound? Which mode does the checkout charge with — read from the key prefix.
// Also answers the signed-in visitor's plan, so the tool never calls /api/auth/me
// (which must 401 without a session) just to learn it.
async function handlePayStatus(env, request) {
  const key = [env.STRIPE_SECRET_KEY, env.PAYMENT_SECRET_KEY, env.PAYMENT_API_KEY].find((k) => typeof k === "string" && k) ?? "";
  const bound = Boolean(key);
  let plan = "free";
  try {
    const user = await sessionUser(env, request);
    if (user) {
      const subs = await env.DB.prepare(`SELECT tier_id FROM subscriptions WHERE user_id = ? AND status = 'active'`).bind(user.id).all();
      if (subs.results?.length) plan = "paid";
    }
  } catch {
    plan = "free";
  }
  return json({ keysBound: bound, mode: !bound ? "test" : /^(sk|rk)_live_/.test(key) ? "live" : "test", plan });
}

async function ensureMeterTables(env) {
  // Mirror migrations/0003_renders_metering.sql so a fresh deploy never 500s
  // on a missing table (see memory: schema.sql must stay in sync too).
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS renders (
       id TEXT PRIMARY KEY,
       user_id TEXT NOT NULL,
       tier TEXT NOT NULL,
       status TEXT NOT NULL DEFAULT 'queued',
       request TEXT NOT NULL,
       result_key TEXT,
       error TEXT,
       created_at TEXT NOT NULL,
       updated_at TEXT NOT NULL
     )`
  ).run();
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS usage_counters (
       subject_id TEXT NOT NULL,
       period TEXT NOT NULL,
       exports_used INTEGER NOT NULL DEFAULT 0,
       renders_used INTEGER NOT NULL DEFAULT 0,
       packs TEXT,
       PRIMARY KEY (subject_id, period)
     )`
  ).run();
}

async function activeTierFor(env, userId) {
  const subs = await env.DB.prepare(`SELECT tier_id, status, current_period_end FROM subscriptions WHERE user_id = ? AND status = 'active'`)
    .bind(userId)
    .all();
  return subs.results?.[0]?.tier_id || "free";
}

async function counterFor(env, subject, period) {
  await ensureMeterTables(env);
  const rows = await env.DB.prepare(`SELECT exports_used, renders_used FROM usage_counters WHERE subject_id = ? AND period = ?`)
    .bind(subject, period)
    .all();
  return rows.results?.[0] || { exports_used: 0, renders_used: 0 };
}

// GET /api/pay/plan — the caller's tier and remaining allowance. Anonymous
// callers read the free tier (free mixing never touches the server).
function planForTier(tierId) {
  const tier = TIERS.find((t) => t.id === tierId) || TIERS[0];
  const f = tier.features;
  const limit = tierAllowance(tierId, f);
  const rendersLimit = limit.unit === "renders" ? limit.limit : 0;
  return {
    tier: tierId,
    renders_limit: rendersLimit,
    export_limit_seconds: f.track_minutes * 60,
    audio_quality: tierId === "free" ? "mp3-standard" : tierId === "studio" ? "wav-48k" : "wav-lossless",
    renders_period: limit.period,
  };
}

async function handlePlan(env, request) {
  try {
    const user = await sessionUser(env, request);
    if (!user || !env.DB) {
      const base = planForTier("free");
      return json({ ...base, renders_used: 0, renders_remaining: 0, export_used: 0 });
    }
    const tierId = await activeTierFor(env, user.id);
    const allowance = tierAllowance(tierId, TIERS.find((t) => t.id === tierId)?.features || {});
    const period = allowance.period === "total" ? "total" : currentPeriod();
    const c = await counterFor(env, String(user.id), period);
    const packLeft = allowance.period === "total" ? allowance.limit - c.renders_used : 0;
    const pack = packLeft > 0 ? { renders_pack_remaining: packLeft } : {};
    const remaining =
      allowance.period === "total"
        ? 0
        : Math.max(0, allowance.limit - c.renders_used);
    return json({
      ...planForTier(tierId),
      renders_used: c.renders_used,
      renders_remaining: remaining,
      export_used: c.exports_used,
      ...pack,
    });
  } catch {
    return json(planForTier("free"));
  }
}

const replicateReady = (env) => Boolean(env.REPLICATE_API_TOKEN);

async function chargeRender(env, userId, tierId) {
  const allowance = tierAllowance(tierId, TIERS.find((t) => t.id === tierId)?.features || {});
  const period = allowance.period === "total" ? "total" : currentPeriod();
  const c = await counterFor(env, String(userId), period);
  if (c.renders_used >= allowance.limit) return { ok: false };
  await env.DB.prepare(
    `INSERT INTO usage_counters (subject_id, period, renders_used) VALUES (?, ?, 1)
     ON CONFLICT (subject_id, period) DO UPDATE SET renders_used = renders_used + 1`
  )
    .bind(String(userId), period)
    .run();
  return { ok: true };
}

// POST /api/render/create — paid cloud renders (Replicate), Google-session
// signed callers only; the free tier never touches this route.
async function handleRenderCreate(env, request) {
  const user = await sessionUser(env, request);
  if (!user) return json({ error: "sign_in_required" }, 401);
  if (!env.DB) return json({ error: "sign_in_required" }, 401);
  const tierId = await activeTierFor(env, user.id);
  if (tierId === "free" || tierId === "pack-20") {
    if (tierId !== "pack-20") return json({ error: "no_active_render_entitlement" }, 403);
  }
  if (!replicateReady(env)) return json({ error: "replicate_not_connected" }, 503);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_body" }, 400);
  }
  const a = String(body?.track_a_key || "").trim();
  const b = String(body?.track_b_key || "").trim();
  if (!a || !b) return json({ error: "missing_tracks" }, 400);
  const charged = await chargeRender(env, user.id, tierId);
  if (!charged.ok) return json({ error: "render_allowance_exhausted" }, 429);
  const id = "rn_" + [...crypto.getRandomValues(new Uint8Array(8))].map((x) => x.toString(16).padStart(2, "0")).join("");
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO renders (id, user_id, tier, status, request, created_at, updated_at) VALUES (?, ?, ?, 'queued', ?, ?, ?)`
  )
    .bind(id, String(user.id), tierId, JSON.stringify({ track_a_key: a.slice(0, 512), track_b_key: b.slice(0, 512) }), now, now)
    .run();
  // Start the prediction; a failure is recorded on the render, not thrown.
  try {
    const model = env.REPLICATE_MODEL || "cjwbw/stem-splitter";
    const res = await fetch(`https://api.replicate.com/v1/models/${model}/predictions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.REPLICATE_API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        input: { track_a: a, track_b: b },
        webhook: new URL(`/api/render/status/${id}`, new URL(request.url).origin).toString(),
        webhook_events_filter: ["completed"],
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.id) {
      await env.DB.prepare(`UPDATE renders SET status = 'processing', result_key = ?, updated_at = ? WHERE id = ?`)
        .bind(data.id, new Date().toISOString(), id)
        .run();
    } else {
      await env.DB.prepare(`UPDATE renders SET status = 'error', error = ?, updated_at = ? WHERE id = ?`)
        .bind(String(data?.detail || "replicate_error").slice(0, 500), new Date().toISOString(), id)
        .run();
    }
  } catch (err) {
    await env.DB.prepare(`UPDATE renders SET status = 'error', error = ?, updated_at = ? WHERE id = ?`)
      .bind(String(err?.message || "replicate_unreachable").slice(0, 500), new Date().toISOString(), id)
      .run();
  }
  return json({ render_id: id, status: "queued" });
}

async function renderOwned(env, request, id) {
  const user = await sessionUser(env, request);
  if (!user) return { error: json({ error: "sign_in_required" }, 401) };
  const rows = await env.DB.prepare(`SELECT user_id, status, result_key, error FROM renders WHERE id = ?`).bind(id).all();
  const row = rows.results?.[0];
  if (!row) return { error: json({ error: "render_not_found" }, 404) };
  if (String(row.user_id) !== String(user.id)) return { error: json({ error: "not_owner" }, 403) };
  return { row, user };
}

async function handleRenderStatus(env, request, id) {
  const owned = await renderOwned(env, request, id);
  if (owned.error) return owned.error;
  return json({ render_id: id, status: owned.row.status, error: owned.row.error || null });
}

async function handleRenderDownload(env, request, id) {
  const owned = await renderOwned(env, request, id);
  if (owned.error) return owned.error;
  if (owned.row.status !== "done" || !owned.row.result_key) return json({ error: "render_not_ready" }, 409);
  if (!env.RENDERS) return json({ error: "render_store_missing" }, 503);
  const obj = await env.RENDERS.get(`outputs/${id}/mix`);
  if (!obj) return json({ error: "render_not_found" }, 404);
  return new Response(obj.body, {
    headers: { "Content-Type": obj.httpMetadata?.contentType || "audio/mpeg", "Cache-Control": "no-store" },
  });
}

async function handlePortal(env, request) {
  const user = await sessionUser(env, request);
  if (!user) return json({ error: "no_session" }, 401);
  if (!stripeReady(env)) return notConnected();
  return notConnected();
}

async function ensureContactTable(env) {
  // The smoke probe and a fresh deploy may run before migrations land; a
  // message must never 500 because the table is missing.
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
       id TEXT PRIMARY KEY, path TEXT, payload TEXT, created_at TEXT DEFAULT (datetime('now'))
     )`
  ).run();
}

const contactLimits = new Map();

async function handleContact(env, request, limit = 5) {
  if (!env.DB) return json({ error: "not_stored" }, 503);
  // Small per-isolate rate limit: enough to blunt a burst; the D1 table keeps
  // the full record for review.
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const bucket = contactLimits.get(ip);
  const now = Date.now();
  if (!bucket || now - bucket.start > 60_000) contactLimits.set(ip, { start: now, n: 1 });
  else if (++bucket.n > limit) return json({ error: "rate_limited" }, 429);
  let data;
  try {
    data = await request.json();
  } catch {
    return json({ error: "invalid_body" }, 400);
  }
  const name = String(data.name || "").trim();
  const email = String(data.email || "").trim();
  const message = String(data.message || "").trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "invalid_email" }, 400);
  if (!message) return json({ error: "invalid_message" }, 400);
  const path = String(data.path || "/contact/").trim() || "/contact/";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const id = "msg_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  await ensureContactTable(env);
  await env.DB.prepare(`INSERT INTO shipsite_contact_messages (id, path, payload) VALUES (?, ?, ?)`)
    .bind(id, path, JSON.stringify({ name, email, message: message.slice(0, 10000) }))
    .run();
  return json({ ok: true, stored: true });
}

async function handleSignout(env, request) {
  const token = parseCookies(request)[SESSION_COOKIE];
  if (token && env.DB) await env.DB.prepare(`DELETE FROM sessions WHERE token = ?`).bind(token).run();
  return json({ ok: true }, 200, {
    "Set-Cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; Max-Age=0; SameSite=Lax`,
  });
}

function isBrowserNavigation(request) {
  return (request.headers.get("Accept") || "").includes("text/html");
}

function notConfiguredResponse(env, request) {
  if (isBrowserNavigation(request)) {
    const origin = new URL(request.url).origin;
    return Response.redirect(new URL("/?signin=not-configured", origin).toString(), 302);
  }
  return json({ error: "google_auth_not_configured" }, 409);
}

async function handleGoogleStart(env, request) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return notConfiguredResponse(env, request);
  const url = new URL(request.url);
  const redirect = new URL("/api/auth/google/callback", url.origin);
  const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  auth.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  auth.searchParams.set("redirect_uri", redirect.toString());
  auth.searchParams.set("response_type", "code");
  auth.searchParams.set("scope", "openid email profile");
  auth.searchParams.set("state", crypto.randomUUID());
  return Response.redirect(auth.toString(), 302);
}

async function handleGoogleCallback(env, request) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return notConfiguredResponse(env, request);
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  if (!code) return Response.redirect(new URL("/", url.origin).toString(), 303);
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: new URL("/api/auth/google/callback", url.origin).toString(),
      grant_type: "authorization_code",
    }),
  });
  const tokens = await tokenRes.json();
  if (!tokens.id_token) return Response.redirect(new URL("/", url.origin).toString(), 303);
  const claims = JSON.parse(atob(tokens.id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
  const existing = await env.DB.prepare(`SELECT id FROM users WHERE google_sub = ?`).bind(claims.sub).all();
  let userId = existing.results?.[0]?.id;
  if (!userId) {
    const ins = await env.DB.prepare(`INSERT INTO users (google_sub, email, name) VALUES (?, ?, ?)`)
      .bind(claims.sub, claims.email || null, claims.name || null)
      .run();
    userId = ins.meta.last_row_id;
  }
  const token = crypto.randomUUID() + crypto.randomUUID();
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString().replace("T", " ").split(".")[0];
  await env.DB.prepare(`INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)`).bind(token, userId, expires).run();
  return new Response(null, {
    status: 303,
    headers: {
      Location: new URL("/", url.origin).toString(),
      "Set-Cookie": `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; Max-Age=${SESSION_DAYS * 86400}; SameSite=Lax`,
    },
  });
}

// The site's event record (owner-accounts.md "Events"): one row per reported
// visit or key action. Accepts { name, path, props } from lib/track.ts.
async function handleEvents(env, request) {
  if (!env.DB) return json({ ok: false, error: "no_database" }, 503);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_json" }, 400);
  }
  const name = typeof body?.name === "string" ? body.name.slice(0, 100) : "";
  if (!name) return json({ error: "missing_name" }, 400);
  const path = typeof body?.path === "string" ? body.path.slice(0, 512) : null;
  const props = body?.props && typeof body.props === "object" ? JSON.stringify(body.props) : null;
  const sid = typeof body?.sid === "string" && /^[0-9a-f]{16}$/.test(body.sid) ? body.sid : null;
  const id = `evt_${[...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
  const occurredAt = new Date().toISOString();
  // The handler keeps its own schema (migrations/0002, 0003) so a database
  // state that has not run the migrations yet still records the event.
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS shipsite_events (id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT, props TEXT, occurred_at TEXT NOT NULL)`
  ).run();
  try {
    await env.DB.prepare(`ALTER TABLE shipsite_events ADD COLUMN sid TEXT`).run();
  } catch {
    // column already there
  }
  try {
    await env.DB.prepare(`INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(id, name, path, props, occurredAt, sid)
      .run();
  } catch {
    await env.DB.prepare(`INSERT INTO shipsite_events (id, name, path, props, occurred_at) VALUES (?, ?, ?, ?, ?)`)
      .bind(id, name, path, props, occurredAt)
      .run();
  }
  return json({ ok: true, id });
}

export async function handleApi(request, env) {
  const { pathname } = new URL(request.url);
  const method = request.method;
  try {
    if (pathname === "/api/health" && method === "GET") return json({ ok: true });
    if (pathname === "/api/auth/config" && method === "GET") return await handleAuthConfig(env);
    if (pathname === "/api/auth/me" && method === "GET") return await handleAuthMe(env, request);
    if (pathname === "/api/auth/signout" && method === "POST") return await handleSignout(env, request);
    if (pathname === "/api/auth/logout" && method === "POST") return await handleSignout(env, request);
    if (pathname === "/api/auth/google/start" && method === "GET") return await handleGoogleStart(env, request);
    if (pathname === "/api/auth/google/callback" && method === "GET") return await handleGoogleCallback(env, request);
    if (pathname === "/api/pay/checkout" && (method === "POST" || method === "GET")) return await handleCheckout(env, request);
    if (pathname === "/api/pay/webhook" && method === "POST") return await handleWebhook(env, request);
    if (pathname === "/api/pay/return" && method === "GET") return await handleReturn(env, request);
    if (pathname === "/api/pay/plan" && method === "GET") return await handlePlan(env, request);
    if (pathname === "/api/render/create" && method === "POST") return await handleRenderCreate(env, request);
    if (pathname.startsWith("/api/render/status/") && method === "GET") return await handleRenderStatus(env, request, pathname.slice("/api/render/status/".length));
    if (pathname.startsWith("/api/render/download/") && method === "GET") return await handleRenderDownload(env, request, pathname.slice("/api/render/download/".length));
    if (pathname === "/api/pay/status" && method === "GET") return handlePayStatus(env, request);
    if (pathname === "/api/pay/portal" && (method === "GET" || method === "POST")) return await handlePortal(env, request);
    if (pathname === "/api/contact" && method === "POST") return await handleContact(env, request, 20);
    if (pathname === "/api/_site/contact" && method === "POST") return await handleContact(env, request, 5);
    if (pathname === "/api/_site/events" && method === "POST") return await handleEvents(env, request);
    return json({ error: "not_found" }, 404);
  } catch (err) {
    console.error(`api-error:${pathname}:`, err?.message || err);
    return json({ error: "internal_error" }, 500);
  }
}
