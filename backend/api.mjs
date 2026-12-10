// Mashup Maker's own /api routes, per .shipsite/plan/backend-contract.md.
// Free-first site: sign-in (Google) and payments are wired but answer their
// not-connected states until the owner's keys are bound. The contact form is
// live: it stores into D1. Cloud renders are metered per the pricing
// contract: free visitors mix in their own browser (no meter), paid tiers
// meter cloud renders through POST /api/render/.

const SESSION_COOKIE = "mm_session";
const SESSION_DAYS = 30;

// The pricing contract's tiers (2026-12): free mixing is browser-only and
// unlimited; paid tiers sell cloud renders. Monthly and yearly plans carry a
// monthly allowance; the pack is a one-time buy.
const TIERS = {
  free: { name: "Free tool", amount_usd: 0, period: "month", cloud_renders: 0, meter_period: null },
  pro: { name: "Pro", amount_usd: 9, period: "month", cloud_renders: 40, meter_period: "monthly" },
  "pro-annual": { name: "Pro yearly", amount_usd: 90, period: "year", cloud_renders: 40, meter_period: "monthly" },
  studio: { name: "Studio", amount_usd: 19, period: "month", cloud_renders: 120, meter_period: "monthly" },
  "studio-annual": { name: "Studio yearly", amount_usd: 190, period: "year", cloud_renders: 120, meter_period: "monthly" },
  "pack-20": { name: "20 Renders", amount_usd: 6, period: "once", cloud_renders: 20, meter_period: "lifetime" },
};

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

function browserNavigation(request) {
  return (request.headers.get("Accept") || "").includes("text/html");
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

function periodKey(kind) {
  const now = new Date();
  if (kind === "hour") return now.toISOString().slice(0, 13);
  if (kind === "minute") return now.toISOString().slice(0, 16);
  return now.toISOString().slice(0, 7); // YYYY-MM
}

function nextMonthStart() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();
}

async function bumpCounter(env, subject, meter, period) {
  if (!env.DB) return 1;
  await env.DB.prepare(
    `INSERT INTO usage_counters (subject, meter, period, used) VALUES (?, ?, ?, 1)
     ON CONFLICT (subject, meter, period) DO UPDATE SET used = used + 1, updated_at = datetime('now')`
  )
    .bind(subject, meter, period)
    .run();
  const row = await env.DB.prepare(
    `SELECT used FROM usage_counters WHERE subject = ? AND meter = ? AND period = ?`
  )
    .bind(subject, meter, period)
    .all();
  return row.results?.[0]?.used ?? 1;
}

async function readCounter(env, subject, meter, period) {
  if (!env.DB) return 0;
  const row = await env.DB.prepare(
    `SELECT used FROM usage_counters WHERE subject = ? AND meter = ? AND period = ?`
  )
    .bind(subject, meter, period)
    .all();
  return row.results?.[0]?.used ?? 0;
}

async function saveEntitlement(env, email, tier) {
  const t = TIERS[tier];
  if (!t) return;
  const renews = t.meter_period === "monthly" ? nextMonthStart() : null;
  if (tier === "pack-20") {
    // Packs accumulate: a second pack adds 20 more lifetime renders.
    const row = await env.DB.prepare(`SELECT tier, cloud_renders_total FROM entitlements WHERE account_email = ?`).bind(email).all();
    const cur = row.results?.[0];
    const total = cur && cur.tier === "pack-20" ? cur.cloud_renders_total + t.cloud_renders : t.cloud_renders;
    await env.DB.prepare(
      `INSERT INTO entitlements (account_email, tier, cloud_renders_total, billing_period, renews_at)
       VALUES (?, 'pack-20', ?, 'lifetime', NULL)
       ON CONFLICT (account_email) DO UPDATE SET tier = 'pack-20', cloud_renders_total = ?, billing_period = 'lifetime', renews_at = NULL, updated_at = datetime('now')`
    )
      .bind(email, total, total)
      .run();
    return;
  }
  await env.DB.prepare(
    `INSERT INTO entitlements (account_email, tier, cloud_renders_total, billing_period, renews_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (account_email) DO UPDATE SET tier = ?, cloud_renders_total = ?, billing_period = ?, renews_at = ?, updated_at = datetime('now')`
  )
    .bind(email, tier, t.cloud_renders, t.meter_period, renews, tier, t.cloud_renders, t.meter_period, renews)
    .run();
}

async function readEntitlement(env, email) {
  if (!env.DB) return { tier: "free", cloud_renders_total: 0, billing_period: "monthly", renews_at: null };
  const row = await env.DB.prepare(`SELECT tier, cloud_renders_total, billing_period, renews_at FROM entitlements WHERE account_email = ?`)
    .bind(email)
    .all();
  const cur = row.results?.[0];
  return cur ?? { tier: "free", cloud_renders_total: 0, billing_period: "monthly", renews_at: null };
}

function meterPeriodFor(entitlement) {
  return entitlement.tier === "pack-20" ? "lifetime" : periodKey("month");
}

function stripeReady(env) {
  return Boolean(env.STRIPE_SECRET_KEY || env.PAYMENT_SECRET_KEY);
}

function paymentsNotConnected(env, request) {
  if (browserNavigation(request)) {
    return Response.redirect(new URL("/pricing/?checkout=unavailable", request.url).toString(), 303);
  }
  return json({ error: "payments_not_connected" }, 503);
}

// ---- auth ----

async function handleAuthConfig(env) {
  return json({ sign_in_ready: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) });
}

async function handleAuthMe(env, request) {
  const user = await sessionUser(env, request);
  if (!user) return json({ error: "no_session" }, 401);
  const ent = await readEntitlement(env, user.email);
  return json({ signed_in: true, email: user.email, name: user.name, tier: ent.tier });
}

async function handleSignout(env, request) {
  const token = parseCookies(request)[SESSION_COOKIE];
  if (token && env.DB) await env.DB.prepare(`DELETE FROM sessions WHERE token = ?`).bind(token).run();
  return json({ ok: true }, 200, {
    "Set-Cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; Max-Age=0; SameSite=Lax`,
  });
}

// ---- cloud renders (POST /api/render/, GET /api/render/:id) ----

const MAX_TRACK_BYTES = 50 * 1024 * 1024;

function noAccount(request) {
  if (browserNavigation(request)) {
    return Response.redirect(new URL("/?signin=required", request.url).toString(), 303);
  }
  return json({ error: "plan_required", detail: "Cloud renders need a plan. Sign in, then start a Pro or Studio plan or buy a render pack." }, 403);
}

async function handleRenderSubmit(env, request) {
  const user = await sessionUser(env, request);
  if (!user || !user.email) return noAccount(request);
  const email = user.email;
  const ent = await readEntitlement(env, email);
  if (!ent.cloud_renders_total) {
    return noAccount(request);
  }
  const burst = await bumpCounter(env, email, "render_submit_minute", periodKey("minute"));
  if (burst > 4) return json({ error: "rate_limited", detail: "Too many render starts in one minute. Try again shortly." }, 429);

  let form;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "invalid_body", detail: "Send the two tracks as a multipart form with track_a and track_b." }, 400);
  }
  const trackA = form.get("track_a");
  const trackB = form.get("track_b");
  if (!(trackA instanceof File) || !(trackB instanceof File) || !trackA.size || !trackB.size) {
    return json({ error: "missing_tracks", detail: "Both track_a and track_b are required." }, 400);
  }
  if (trackA.size > MAX_TRACK_BYTES || trackB.size > MAX_TRACK_BYTES) {
    return json({ error: "file_too_large", detail: "Each track must be 50 MB or less." }, 413);
  }

  const meterPeriod = meterPeriodFor(ent);
  const used = await readCounter(env, email, "cloud_renders", meterPeriod);
  if (used >= ent.cloud_renders_total) {
    return json(
      { error: "limit_reached", allowance: { cloud_renders_used: used, cloud_renders_total: ent.cloud_renders_total, resets_at: ent.renews_at } },
      429
    );
  }

  if (!env.REPLICATE_API_TOKEN || !env.REPLICATE_MODEL_VERSION) return json({ error: "replicate_not_connected" }, 503);

  const input = { track_a: trackA, track_b: trackB };
  const options = {};
  for (const key of ["crossfade", "match_tempo", "output_format"]) {
    const v = form.get(key);
    if (typeof v === "string" && v) options[key] = v;
  }
  if (typeof options.crossfade === "string" && options.crossfade !== "") options.crossfade = Number(options.crossfade);
  if (form.get("match_tempo") === "false") options.match_tempo = false;

  const res = await fetch("https://api.replicate.com/v1/predictions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.REPLICATE_API_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ version: env.REPLICATE_MODEL_VERSION, input }),
  });
  if (!res.ok) {
    return json({ error: "render_submit_failed", detail: `The render service answered ${res.status}.` }, 502);
  }
  const prediction = await res.json();
  const renderId = `rdr_${[...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
  await env.DB.prepare(
    `INSERT INTO renders (id, account_email, prediction_id, status) VALUES (?, ?, ?, ?)`
  )
    .bind(renderId, email, prediction.id, prediction.status || "starting")
    .run();
  await bumpCounter(env, email, "cloud_renders", meterPeriod);
  return json({ render_id: renderId, status: prediction.status || "starting" }, 201);
}

async function handleRenderGet(env, request, id) {
  if (!env.DB) return json({ error: "not_stored" }, 503);
  const user = await sessionUser(env, request);
  if (!user) return json({ error: "not_found" }, 404);
  const row = await env.DB.prepare(`SELECT id, prediction_id, status, result_urls, expires_at, account_email FROM renders WHERE id = ?`)
    .bind(id)
    .all();
  const render = row.results?.[0];
  if (!render || render.account_email !== user.email) return json({ error: "not_found" }, 404);
  let status = render.status;
  let resultUrls = render.result_urls ? JSON.parse(render.result_urls) : null;
  let expiresAt = render.expires_at;
  if (render.prediction_id && !["succeeded", "failed", "canceled"].includes(status) && env.REPLICATE_API_TOKEN) {
    const res = await fetch(`https://api.replicate.com/v1/predictions/${render.prediction_id}`, {
      headers: { Authorization: `Bearer ${env.REPLICATE_API_TOKEN}` },
    });
    if (res.ok) {
      const prediction = await res.json();
      status = prediction.status;
      resultUrls = prediction.output || resultUrls;
      expiresAt = expiresAt || (status === "succeeded" ? new Date(Date.now() + 86400000).toISOString() : null);
      await env.DB.prepare(`UPDATE renders SET status = ?, result_urls = ?, expires_at = ? WHERE id = ?`)
        .bind(status, resultUrls ? JSON.stringify(resultUrls) : null, expiresAt, render.id)
        .run();
    }
  }
  return json({ render_id: render.id, status, result_urls: resultUrls, expires_at: expiresAt });
}

// ---- payments ----

async function handleCheckout(env, request) {
  const url = new URL(request.url);
  const tierId = url.searchParams.get("plan") || url.searchParams.get("tier") || "";
  const tier = TIERS[tierId];
  if (!tier || tierId === "free") {
    if (browserNavigation(request)) return Response.redirect(new URL("/pricing/", request.url).toString(), 303);
    return json({ error: "invalid_tier" }, 400);
  }
  const user = await sessionUser(env, request);
  if (!user) {
    if (browserNavigation(request)) return Response.redirect(new URL("/?signin=required", request.url).toString(), 303);
    return json({ error: "auth_required", detail: "Sign in before starting a plan." }, 401);
  }
  const secret = env.STRIPE_SECRET_KEY || env.PAYMENT_SECRET_KEY;
  const priceId =
    tierId === "pack-20"
      ? env.STRIPE_PRICE_PACK_20
      : { pro: env.STRIPE_PRICE_PRO, "pro-annual": env.STRIPE_PRICE_PRO_ANNUAL, studio: env.STRIPE_PRICE_STUDIO, "studio-annual": env.STRIPE_PRICE_STUDIO_ANNUAL }[tierId];
  if (!secret || !priceId) return paymentsNotConnected(env, request);
  // Stripe hosted checkout. The preview charges with the test key, production
  // with the live key: each environment binds its own variables.
  const origin = url.origin;
  const body = new URLSearchParams({
    mode: tier.period === "once" ? "payment" : "subscription",
    "line_items[0][price]": priceId,
    "line_items[0][quantity]": "1",
    customer_email: user.email,
    success_url: `${origin}/api/pay/return?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/pricing/`,
    "metadata[shipsite_project_id]": env.SHIPSITE_PROJECT_ID || "",
    "metadata[shipsite_tier_id]": tierId,
    "subscription_data[metadata][shipsite_project_id]": env.SHIPSITE_PROJECT_ID || "",
    "subscription_data[metadata][shipsite_tier_id]": tierId,
  });
  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  if (!res.ok) return paymentsNotConnected(env, request);
  const session = await res.json();
  return json({ checkout_url: session.url }, 201);
}

async function handlePortal(env, request) {
  const user = await sessionUser(env, request);
  if (!user) {
    if (browserNavigation(request)) return Response.redirect(new URL("/?signin=required", request.url).toString(), 303);
    return json({ error: "auth_required" }, 401);
  }
  const secret = env.STRIPE_SECRET_KEY || env.PAYMENT_SECRET_KEY;
  if (!secret) return paymentsNotConnected(env, request);
  const res = await fetch("https://api.stripe.com/v1/billing_portal/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      customer: user.email,
      return_url: new URL("/pricing/", request.url).toString(),
    }),
  });
  if (!res.ok) return paymentsNotConnected(env, request);
  const portal = await res.json();
  return json({ portal_url: portal.url }, 201);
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
  if (env.DB && event.type === "checkout.session.completed") {
    const obj = event.data?.object || {};
    const email = obj.customer_details?.email || obj.customer_email;
    const tier = obj.metadata?.shipsite_tier_id;
    if (email && tier && TIERS[tier]) {
      await saveEntitlement(env, email, tier);
      await env.DB.prepare(`INSERT OR IGNORE INTO orders (id, account_email, tier, amount_usd, provider_ref) VALUES (?, ?, ?, ?, ?)`)
        .bind(obj.id || crypto.randomUUID(), email, tier, TIERS[tier].amount_usd, obj.subscription || obj.id)
        .run();
    }
  }
  return json({ received: true });
}

async function handleReturn(env, request) {
  const url = new URL(request.url);
  const target = new URL("/pricing/?checkout=complete", url.origin);
  try {
    const user = await sessionUser(env, request);
    if (!user) return Response.redirect(new URL("/?signin=required", url.origin).toString(), 303);
    // The webhook grants the plan; the return URL is a landing page only.
  } catch {}
  return Response.redirect(target.toString(), 303);
}

async function handlePayStatus(env, request) {
  const key = [env.STRIPE_SECRET_KEY, env.PAYMENT_SECRET_KEY].find((k) => typeof k === "string" && k) ?? "";
  const bound = Boolean(key);
  let tier = "free";
  try {
    const user = await sessionUser(env, request);
    if (user) {
      const ent = await readEntitlement(env, user.email);
      tier = ent.tier;
    }
  } catch {
    tier = "free";
  }
  return json({ keysBound: bound, mode: !bound ? "test" : /^sk_live_|^rk_live_/.test(key) ? "live" : "test", plan: tier });
}

// probe_safe: no auth required. Signed out it reports the free tier.
async function handlePlan(env, request) {
  let tier = "free";
  let used = 0;
  let ent = { cloud_renders_total: 0, renews_at: null };
  try {
    const user = await sessionUser(env, request);
    if (user) {
      ent = await readEntitlement(env, user.email);
      tier = ent.tier;
      used = await readCounter(env, user.email, "cloud_renders", meterPeriodFor(ent));
    }
  } catch {
    tier = "free";
  }
  return json({
    tier,
    cloud_renders_total: ent.cloud_renders_total,
    cloud_renders_used: used,
    resets_at: ent.renews_at,
    tiers: Object.entries(TIERS).map(([id, t]) => ({ id, name: t.name, amount_usd: t.amount_usd, period: t.period, cloud_renders: t.cloud_renders })),
  });
}

// ---- contact ----

async function handleContact(env, request) {
  if (!env.DB) return json({ error: "not_stored" }, 503);
  let data;
  try {
    data = await request.json();
  } catch {
    return json({ error: "invalid_body" }, 400);
  }
  const email = String(data.email || "").trim();
  const message = String(data.message || "").trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "invalid_email" }, 400);
  if (!message) return json({ error: "invalid_message" }, 400);
  const visitor = request.headers.get("cf-connecting-ip") || "unknown";
  const bucket = periodKey("hour");
  let sent = 0;
  let storedOk = true;
  try {
    sent = await bumpCounter(env, `${visitor}:${email}`, "contact", bucket);
    if (sent > 5) return json({ error: "rate_limited", detail: "Five messages an hour is the limit. Please try again later." }, 429);
    await env.DB.prepare(`INSERT INTO shipsite_contact_messages (email, message) VALUES (?, ?)`).bind(email, message.slice(0, 10000)).run();
  } catch (err) {
    storedOk = false;
    console.error("contact-error:", err?.message || err);
  }
  if (!storedOk) return json({ error: "not_stored" }, 503);
  return json({ ok: true, stored: true });
}

// ---- events ----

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

// ---- Google sign-in ----

function notConfiguredResponse(env, request) {
  if (browserNavigation(request)) {
    return Response.redirect(new URL("/?signin=not-configured", new URL(request.url).origin).toString(), 302);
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

export async function handleApi(request, env) {
  const { pathname } = new URL(request.url);
  const method = request.method;
  try {
    if (pathname === "/api/health" && method === "GET") return json({ ok: true });
    if (pathname === "/api/auth/config" && method === "GET") return await handleAuthConfig(env);
    if (pathname === "/api/auth/me" && method === "GET") return await handleAuthMe(env, request);
    if ((pathname === "/api/auth/logout" || pathname === "/api/auth/signout") && method === "POST") return await handleSignout(env, request);
    if (pathname === "/api/auth/google/start" && method === "GET") return await handleGoogleStart(env, request);
    if (pathname === "/api/auth/google/callback" && method === "GET") return await handleGoogleCallback(env, request);
    if (pathname === "/api/render/" && method === "POST") return await handleRenderSubmit(env, request);
    if (pathname.startsWith("/api/render/") && method === "GET") return await handleRenderGet(env, request, pathname.slice("/api/render/".length));
    if ((pathname === "/api/pay/checkout") && (method === "POST" || method === "GET")) return await handleCheckout(env, request);
    if (pathname === "/api/pay/webhook" && method === "POST") return await handleWebhook(env, request);
    if (pathname === "/api/pay/return" && method === "GET") return await handleReturn(env, request);
    if (pathname === "/api/pay/plan" && method === "GET") return await handlePlan(env, request);
    if (pathname === "/api/pay/status" && method === "GET") return handlePayStatus(env, request);
    if (pathname === "/api/pay/portal" && (method === "GET" || method === "POST")) return await handlePortal(env, request);
    if ((pathname === "/api/_site/contact" || pathname === "/api/contact") && method === "POST") return await handleContact(env, request);
    if (pathname === "/api/_site/events" && method === "POST") return await handleEvents(env, request);
    return json({ error: "not_found" }, 404);
  } catch (err) {
    console.error(`api-error:${pathname}:`, err?.message || err);
    return json({ error: "internal_error" }, 500);
  }
}
