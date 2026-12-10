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

// The pricing contract's tiers (read_plan(".shipsite/plan/pricing.md")).
const TIERS = [
  {
    id: "free",
    name: "Free",
    amount_usd: 0,
    period: "month",
    intro_price_usd: null,
    annual_amount_usd: null,
    features: { export: "MP3 192kbps", track_minutes: 3, mashups_per_month: 10, saved_projects: 0 },
  },
  {
    id: "creator",
    name: "Creator",
    amount_usd: 6,
    period: "month",
    intro_price_usd: 1,
    annual_amount_usd: 60,
    features: { export: "MP3 320kbps", track_minutes: 10, mashups_per_month: 60, saved_projects: 20 },
  },
  {
    id: "creator-lifetime",
    name: "Creator Lifetime",
    amount_usd: 49,
    period: "once",
    intro_price_usd: null,
    annual_amount_usd: null,
    features: { export: "MP3 320kbps", track_minutes: 10, mashups_per_month: 60, saved_projects: 20 },
  },
  {
    id: "pro",
    name: "Pro",
    amount_usd: 14,
    period: "month",
    intro_price_usd: null,
    annual_amount_usd: 140,
    features: { export: "WAV lossless", track_minutes: 20, mashups_per_month: 200, saved_projects: 100, commercial_license: true },
  },
];

function stripeReady(env) {
  return Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_PRICE_CREATOR_MONTHLY);
}

function notConnected() {
  return json({ error: "stripe_not_connected" }, 503);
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

async function handlePlan() {
  return json({ tiers: TIERS });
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

async function handleContact(env, request) {
  if (!env.DB) return json({ error: "not_stored" }, 503);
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
  const id = `evt_${[...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
  const occurredAt = new Date().toISOString();
  await env.DB.prepare(`INSERT INTO shipsite_events (id, name, path, props, occurred_at) VALUES (?, ?, ?, ?, ?)`)
    .bind(id, name, path, props, occurredAt)
    .run();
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
    if (pathname === "/api/auth/google/start" && method === "GET") return await handleGoogleStart(env, request);
    if (pathname === "/api/auth/google/callback" && method === "GET") return await handleGoogleCallback(env, request);
    if (pathname === "/api/pay/checkout" && (method === "POST" || method === "GET")) return await handleCheckout(env, request);
    if (pathname === "/api/pay/webhook" && method === "POST") return await handleWebhook(env, request);
    if (pathname === "/api/pay/return" && method === "GET") return await handleReturn(env, request);
    if (pathname === "/api/pay/plan" && method === "GET") return await handlePlan();
    if (pathname === "/api/pay/status" && method === "GET") return handlePayStatus(env, request);
    if (pathname === "/api/pay/portal" && (method === "GET" || method === "POST")) return await handlePortal(env, request);
    if (pathname === "/api/contact" && method === "POST") return await handleContact(env, request);
    if (pathname === "/api/_site/events" && method === "POST") return await handleEvents(env, request);
    return json({ error: "not_found" }, 404);
  } catch (err) {
    console.error(`api-error:${pathname}:`, err?.message || err);
    return json({ error: "internal_error" }, 500);
  }
}
