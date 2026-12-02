// The site's API: account (Google sign-in), payments (the pricing contract's
// checkout, webhook, return and portal), cloud stem separation (Pro) and the
// contact form. Free mixing never calls any of this — it runs in the browser.
//
// Each route follows .shipsite/plan/backend-contract.md: metered routes count
// in shipsite_usage_quotas, subscriptions live in shipsite_subscriptions, and
// every address a visitor can click answers with a page, a file or a redirect
// — raw JSON errors are for scripts only.

import {
  jsonResponse,
  wantsHtml,
  humanPage,
  sessionEmail,
  createSession,
  clearSessionCookie,
  planFor,
  planIsActive,
  periodMonth,
  periodHour,
  quotaCount,
  quotaBump,
  visitorId,
  getCookie,
  cookieHeader,
  paymentsConfigured,
  replicateConfigured,
} from "./util.mjs";

import { STATE_COOKIE, RETURN_COOKIE } from "./util.mjs";

const FREE_SONG_CAP_SECONDS = 360; // 6 minutes
const PRO_SONG_CAP_SECONDS = 720; // 12 minutes
const PRO_SEPARATIONS_PER_MONTH = 60;
const CONTACT_LIMIT_PER_HOUR = 5;
const CONTACT_ROUTE = "/api/_site/contact";
const SEPARATE_ROUTE = "stems/separate";

const SITE_LINKS = [
  { href: "/", label: "Back to the mixer" },
  { href: "/pricing/", label: "Pricing" },
];

function isProduction(env) {
  return env.SHIPSITE_ENVIRONMENT === "production";
}

// A return path is only followed when it is a path on this site.
function safeReturn(value) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

function googleReady(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

// ---------------------------------------------------------------- auth ---

async function authConfig(env) {
  // The readiness probe reads exactly this shape; the header's Sign in button
  // renders only when it is true.
  return jsonResponse({ sign_in_ready: googleReady(env) });
}

async function authStart(request, env, url) {
  if (!googleReady(env)) {
    if (wantsHtml(request)) {
      return Response.redirect(`${url.origin}/?sign-in=unavailable`, 302);
    }
    return jsonResponse({ error: "google_auth_not_configured" }, 409);
  }
  const state = crypto.randomUUID().replace(/-/g, "");
  const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  auth.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  auth.searchParams.set("redirect_uri", `${url.origin}/api/auth/google/callback`);
  auth.searchParams.set("response_type", "code");
  auth.searchParams.set("scope", "openid email profile");
  auth.searchParams.set("state", state);
  auth.searchParams.set("prompt", "select_account");
  const returnTo = safeReturn(url.searchParams.get("return") ?? "/");
  const cookies = [
    cookieHeader(STATE_COOKIE, state, 600),
    cookieHeader(RETURN_COOKIE, encodeURIComponent(returnTo), 600),
  ].join(", ");
  return new Response(null, { status: 302, headers: { Location: auth.toString(), "Set-Cookie": cookies } });
}

function idTokenEmail(idToken) {
  try {
    const payload = idToken.split(".")[1];
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(json).email ?? null;
  } catch {
    return null;
  }
}

async function authCallback(request, env, url) {
  const backTo = (redirect) => Response.redirect(`${url.origin}${redirect}`, 302);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!googleReady(env) || !code || !state || state !== getCookie(request, STATE_COOKIE)) {
    return backTo("/?sign-in=failed");
  }
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${url.origin}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) return backTo("/?sign-in=failed");
  const token = await tokenRes.json();
  const email = idTokenEmail(token.id_token ?? "");
  if (!email) return backTo("/?sign-in=failed");
  const sessionCookie = await createSession(env, email);
  const returnTo = safeReturn(getCookie(request, RETURN_COOKIE) || "/");
  const cookies = [sessionCookie, cookieHeader(STATE_COOKIE, "", 0), cookieHeader(RETURN_COOKIE, "", 0)].join(", ");
  return new Response(null, { status: 302, headers: { Location: returnTo, "Set-Cookie": cookies } });
}

async function authMe(request, env) {
  const email = await sessionEmail(env, request);
  if (!email) return jsonResponse({ error: "unauthenticated" }, 401);
  const plan = await planFor(env, email);
  return jsonResponse({ email, tier: planIsActive(plan) ? "pro" : "free", status: plan.status });
}

async function authLogout(request, env) {
  const id = getCookie(request, "mm_session");
  if (id && env.DB) {
    await env.DB.prepare("DELETE FROM shipsite_sessions WHERE id = ?").bind(id).run();
  }
  return new Response(null, { status: 302, headers: { Location: "/", "Set-Cookie": clearSessionCookie() } });
}

// --------------------------------------------------------------- payment ---

async function payPlan(request, env) {
  const email = await sessionEmail(env, request);
  const plan = await planFor(env, email);
  const pro = planIsActive(plan);
  const used = pro
    ? await quotaCount(env, { accountEmail: email, route: SEPARATE_ROUTE, period: periodMonth() })
    : 0;
  return jsonResponse({
    tier: pro ? "pro" : "free",
    separations_limit: pro ? PRO_SEPARATIONS_PER_MONTH : 0,
    separations_used: used,
    song_cap_seconds: pro ? PRO_SONG_CAP_SECONDS : FREE_SONG_CAP_SECONDS,
    cloud_separation: pro,
  });
}

// Stripe-shaped checkout creation; only reachable once the owner connects the
// payment platform (PAYMENT_PROVIDER + PAYMENT_SECRET_KEY).
async function createCheckout(request, env, url, plan) {
  const form = new URLSearchParams();
  const monthly = plan !== "pro-annual";
  form.set("mode", "subscription");
  form.set("success_url", `${url.origin}/api/pay/return?status=success`);
  form.set("cancel_url", `${url.origin}/pricing/?checkout=cancelled`);
  form.set("line_items[0][quantity]", "1");
  form.set("line_items[0][price_data][currency]", "usd");
  form.set("line_items[0][price_data][recurring][interval]", monthly ? "month" : "year");
  form.set("line_items[0][price_data][unit_amount]", monthly ? "900" : "9000");
  form.set("line_items[0][price_data][product_data][name]", monthly ? "Mashup Maker Pro (monthly)" : "Mashup Maker Pro (yearly)");
  form.set("subscription_data[metadata][plan]", monthly ? "pro" : "pro-annual");
  const email = await sessionEmail(env, request);
  form.set("customer_email", email ?? "");
  form.set("subscription_data[metadata][account_email]", email ?? "");
  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.PAYMENT_SECRET_KEY}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form,
  });
  if (!res.ok) return null;
  return res.json();
}

async function payCheckoutPost(request, env, url) {
  const email = await sessionEmail(env, request);
  if (!email) return jsonResponse({ error: "unauthenticated" }, 401);
  if (!paymentsConfigured(env)) return jsonResponse({ error: "payments_not_set_up" }, 503);
  const body = await readJson(request);
  const plan = body.plan === "pro" || body.plan === "pro-annual" ? body.plan : null;
  if (!plan) return jsonResponse({ error: "unknown_plan" }, 400);
  const session = await createCheckout(request, env, url, plan);
  if (!session?.url) return jsonResponse({ error: "checkout_failed" }, 502);
  await workerEvent(env, "checkout_started", "/pricing/", { plan });
  return jsonResponse({ url: session.url, id: session.id });
}

// The pricing page's buy links land here as a visitor's navigation click.
async function payCheckoutGet(request, env, url) {
  const preview = !isProduction(env);
  if (!paymentsConfigured(env)) {
    return humanPage({
      title: "Checkout is not connected yet",
      heading: "Checkout is not connected yet",
      message:
        "Pro is on its way — the payment platform isn't connected on this site yet, so checkout can't start and nothing can be charged. The two-song mixer stays free and needs no account.",
      links: SITE_LINKS,
      preview,
    });
  }
  const email = await sessionEmail(env, request);
  if (!email) {
    return Response.redirect(`${url.origin}/api/auth/google/start?return=${encodeURIComponent("/pricing/")}`, 302);
  }
  const plan = url.searchParams.get("plan") === "pro-annual" ? "pro-annual" : "pro";
  const session = await createCheckout(request, env, url, plan);
  if (!session?.url) {
    return humanPage({
      title: "Checkout could not start",
      heading: "Checkout could not start",
      message: "The checkout could not be created just now — please try again in a minute.",
      links: SITE_LINKS,
      preview,
    });
  }
  return Response.redirect(session.url, 303);
}

async function hmacHex(secret, text) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function payWebhook(request, env) {
  if (!env.PAYMENT_WEBHOOK_SECRET) return jsonResponse({ error: "payments_not_set_up" }, 503);
  const body = await request.text();
  const signature = request.headers.get("stripe-signature") ?? "";
  const parts = Object.fromEntries(
    signature.split(",").map((piece) => piece.split("="))
  );
  if (!parts.t || !parts.v1 || (await hmacHex(env.PAYMENT_WEBHOOK_SECRET, `${parts.t}.${body}`)) !== parts.v1) {
    return jsonResponse({ error: "invalid_signature" }, 400);
  }
  let event;
  try {
    event = JSON.parse(body);
  } catch {
    return jsonResponse({ error: "invalid_payload" }, 400);
  }
  const obj = event.data?.object ?? {};
  const email = obj.metadata?.account_email ?? obj.customer_email ?? obj.customer_details?.email;
  if (email && env.DB) {
    if (
      event.type === "checkout.session.completed" ||
      event.type === "customer.subscription.created" ||
      event.type === "customer.subscription.updated"
    ) {
      const active = ["active", "trialing", "past_due"].includes(obj.status);
      await env.DB
        .prepare(
          `INSERT INTO shipsite_subscriptions (account_email, tier, status, renews_at)
           VALUES (?, 'pro', ?, ?)
           ON CONFLICT (account_email)
           DO UPDATE SET tier = 'pro', status = excluded.status, renews_at = excluded.renews_at`
        )
        .bind(email, active ? obj.status : "canceled", obj.current_period_end ? obj.current_period_end * 1000 : null)
        .run();
    } else if (event.type === "customer.subscription.deleted") {
      await env.DB
        .prepare("UPDATE shipsite_subscriptions SET tier = 'free', status = 'canceled' WHERE account_email = ?")
        .bind(email)
        .run();
    }
  }
  // The funnel's money events: the provider confirmed the charge, so the row
  // is fact (checkout_completed and purchase on the completed session,
  // refund when the charge comes back).
  if (env.DB && (event.type === "checkout.session.completed" || event.type === "customer.subscription.created")) {
    const usd = typeof obj.amount_total === "number" ? Math.round(obj.amount_total) / 100 : null;
    await workerEvent(env, "checkout_completed", "/pricing/", { plan: obj.metadata?.plan ?? "pro", amount_usd: usd });
    await workerEvent(env, "purchase", "/pricing/", { plan: obj.metadata?.plan ?? "pro", amount_usd: usd });
  } else if (env.DB && event.type === "charge.refunded") {
    const usd = typeof obj.amount_refunded === "number" ? Math.round(obj.amount_refunded) / 100 : null;
    await workerEvent(env, "refund", "/pricing/", { plan: obj.metadata?.plan ?? "pro", amount_usd: usd });
  }
  return jsonResponse({ received: true });
}

async function payReturn(request, env) {
  const preview = !isProduction(env);
  if (!paymentsConfigured(env)) {
    return humanPage({
      title: "No payment was taken",
      heading: "No payment was taken",
      message:
        "Checkout isn't connected on this site yet, so nothing was charged. The two-song mixer stays free and needs no account.",
      links: SITE_LINKS,
      preview,
    });
  }
  return Response.redirect(`${url.origin}/pricing/?checkout=return`, 303);
}

async function payPortal(request, env, url) {
  const preview = !isProduction(env);
  if (!paymentsConfigured(env)) {
    return humanPage({
      title: "Billing portal is not connected yet",
      heading: "Billing portal is not connected yet",
      message:
        "Once the payment platform is connected, plan changes and cancellations happen here. Right now there is nothing to manage — and nothing has been charged.",
      links: SITE_LINKS,
      preview,
    });
  }
  const email = await sessionEmail(env, request);
  if (!email) {
    if (wantsHtml(request)) {
      return Response.redirect(`${url.origin}/api/auth/google/start?return=${encodeURIComponent("/api/pay/portal")}`, 302);
    }
    return jsonResponse({ error: "unauthenticated" }, 401);
  }
  const lookup = await fetch(`https://api.stripe.com/v1/customers?email=${encodeURIComponent(email)}&limit=1`, {
    headers: { Authorization: `Bearer ${env.PAYMENT_SECRET_KEY}` },
  });
  const customers = await lookup.json().catch(() => ({}));
  const customerId = customers.data?.[0]?.id;
  if (!customerId) {
    return humanPage({
      title: "No billing yet",
      heading: "No billing yet",
      message: "There is no subscription on this account to manage yet.",
      links: SITE_LINKS,
      preview,
    });
  }
  const portalRes = await fetch("https://api.stripe.com/v1/billing_portal/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.PAYMENT_SECRET_KEY}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ customer: customerId, return_url: `${url.origin}/pricing/` }),
  });
  const portal = await portalRes.json().catch(() => ({}));
  if (!portal.url) return jsonResponse({ error: "portal_failed" }, 502);
  return Response.redirect(portal.url, 303);
}

// ------------------------------------------------- cloud stem separation ---

function stemsFromOutput(output) {
  const stems = [];
  const push = (name, value) => {
    if (typeof value === "string") stems.push({ name, url: value });
  };
  if (Array.isArray(output)) {
    output.forEach((value, index) => push(`stem-${index + 1}`, value));
  } else if (output && typeof output === "object") {
    for (const [name, value] of Object.entries(output)) push(name, value);
  }
  return stems;
}

async function stemsSeparate(request, env) {
  const email = await sessionEmail(env, request);
  if (!email) return jsonResponse({ error: "unauthenticated" }, 401);
  const plan = await planFor(env, email);
  if (!planIsActive(plan)) return jsonResponse({ error: "subscription_required" }, 402);
  if (!replicateConfigured(env)) return jsonResponse({ error: "replicate_not_connected" }, 503);
  const body = await readJson(request);
  const audioUrl = typeof body.audio_url === "string" && body.audio_url.startsWith("http") ? body.audio_url : null;
  if (!audioUrl) return jsonResponse({ error: "invalid_audio_url" }, 400);
  const used = await quotaCount(env, { accountEmail: email, route: SEPARATE_ROUTE, period: periodMonth() });
  if (used >= PRO_SEPARATIONS_PER_MONTH) return jsonResponse({ error: "quota_exceeded" }, 429);

  const jobId = crypto.randomUUID();
  await env.DB
    .prepare(
      "INSERT INTO shipsite_stem_jobs (id, account_email, status, stems_json, created_at) VALUES (?, ?, 'processing', NULL, ?)"
    )
    .bind(jobId, email, Date.now())
    .run();

  const input = { audio: audioUrl, track: body.track === "song-b" ? "song-b" : "song-a" };
  const payload = env.REPLICATE_DEMUCS_VERSION
    ? { version: env.REPLICATE_DEMUCS_VERSION, input }
    : { model: env.REPLICATE_DEMUCS_MODEL ?? "cjwbw/demucs", input };
  const predictionRes = await fetch("https://api.replicate.com/v1/predictions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.REPLICATE_API_TOKEN}`,
      "Content-Type": "application/json",
      Prefer: "wait",
    },
    body: JSON.stringify(payload),
  });
  const prediction = await predictionRes.json().catch(() => ({}));
  const status =
    prediction.status === "succeeded" ? "succeeded" : prediction.status === "failed" || prediction.error ? "failed" : "processing";
  const stems = status === "succeeded" ? stemsFromOutput(prediction.output) : [];
  await env.DB
    .prepare("UPDATE shipsite_stem_jobs SET status = ?, stems_json = ? WHERE id = ?")
    .bind(status, stems.length ? JSON.stringify(stems) : null, jobId)
    .run();
  await quotaBump(env, { accountEmail: email, route: SEPARATE_ROUTE, period: periodMonth() });
  return jsonResponse({ job_id: jobId, status, stems });
}

async function stemsJob(request, env, url) {
  const email = await sessionEmail(env, request);
  if (!email) return jsonResponse({ error: "unauthenticated" }, 401);
  const id = url.pathname.split("/").filter(Boolean).pop() ?? "";
  const row = await env.DB
    .prepare("SELECT id, status, stems_json, created_at FROM shipsite_stem_jobs WHERE id = ? AND account_email = ?")
    .bind(id, email)
    .first();
  if (!row) return jsonResponse({ error: "job_not_found" }, 404);
  return jsonResponse({
    job_id: row.id,
    status: row.status,
    stems: row.stems_json ? JSON.parse(row.stems_json) : [],
    created_at: row.created_at,
  });
}

// ---------------------------------------------------------------- contact ---

async function contact(request, env) {
  const body = await readJson(request);
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message) return jsonResponse({ error: "message_required" }, 400);
  if (!email || !email.includes("@")) return jsonResponse({ error: "email_required" }, 400);
  const id = await visitorId(request);
  const period = periodHour();
  const used = await quotaCount(env, { visitorId: id, route: CONTACT_ROUTE, period });
  if (used >= CONTACT_LIMIT_PER_HOUR) return jsonResponse({ error: "rate_limited" }, 429);
  await quotaBump(env, { visitorId: id, route: CONTACT_ROUTE, period });
  await env.DB
    .prepare("INSERT INTO shipsite_contact_messages (id, email, message, created_at) VALUES (?, ?, ?, ?)")
    .bind(crypto.randomUUID(), email, message, Date.now())
    .run();
  return jsonResponse({ ok: true });
}

// -------------------------------------------- client events (measurement) ---

const EVENTS_ROUTE = "/api/_site/events";
const EVENTS_LIMIT_PER_HOUR = 120;
const EVENT_NAME = /^[a-z][a-z0-9_]{1,39}$/;
// The payment funnel is the Worker's own record: only its checkout and
// webhook code writes these (with "evs_" ids, after the provider confirmed
// the charge), so the client route refuses them.
const WORKER_ONLY_EVENTS = new Set(["purchase", "refund", "checkout_started", "checkout_completed"]);

function eventId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return "evt_" + Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

// Props are a few short scalars (a format, a duration, a reason code).
// Anything long or structured is dropped, so what the visitor typed or
// uploaded — file names included — never reaches the table.
function cleanEventProps(value) {
  const out = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return out;
  for (const [key, val] of Object.entries(value)) {
    if (typeof key !== "string" || key.length === 0 || key.length > 40) continue;
    if (typeof val === "number" && Number.isFinite(val)) out[key] = val;
    else if (typeof val === "boolean") out[key] = val;
    else if (typeof val === "string" && val.length > 0 && val.length <= 64) out[key] = val;
    if (Object.keys(out).length >= 12) break;
  }
  return out;
}

// The Worker's own funnel rows (checkout_started, checkout_completed,
// purchase, refund): written with "evs_" ids once the provider confirmed the
// money, never by the browser — the route above refuses these names.
async function workerEvent(env, name, path, props) {
  if (!env.DB) return;
  try {
    await env.DB
      .prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)")
      .bind("evs_" + eventId().slice(4), name, path, JSON.stringify(cleanEventProps(props)), new Date().toISOString(), "")
      .run();
  } catch {
    // A measurement row never breaks the payment path.
  }
}

// POST /api/_site/events — the sink of the client helper in lib/measure.ts
// (owner-accounts.md, "Events"): one anonymous row per measured action, or a
// 4xx for a body it refuses. Never 404, never a page.
async function recordEvent(request, env) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const name = typeof body.name === "string" ? body.name : "";
  if (!EVENT_NAME.test(name)) return jsonResponse({ error: "bad_event_name" }, 400);
  if (WORKER_ONLY_EVENTS.has(name)) return jsonResponse({ error: "worker_only_event" }, 400);
  const path = typeof body.path === "string" ? body.path : "";
  if (!path.startsWith("/") || path.length > 200) return jsonResponse({ error: "bad_path" }, 400);
  const sid = typeof body.sid === "string" ? body.sid.slice(0, 64) : "";
  // This site measures in aggregate mode: the page sends no sid, and every
  // row stays an anonymous count. Rate-limit per visitor (QA's header names
  // the visit when present).
  if (!env.DB) return jsonResponse({ ok: true, stored: false });
  const visitor = request.headers.get("x-shipsite-qa-visit") || (await visitorId(request));
  const period = periodHour();
  // Measurement must never take a request down with it: a store that is not
  // migrated yet (a fresh local check database) only loses the event.
  let used = 0;
  try {
    used = await quotaCount(env, { visitorId: visitor, route: EVENTS_ROUTE, period });
  } catch (error) {
    console.error("events quota read failed:", error);
  }
  if (used >= EVENTS_LIMIT_PER_HOUR) return jsonResponse({ error: "rate_limited" }, 429);
  try {
    await quotaBump(env, { visitorId: visitor, route: EVENTS_ROUTE, period });
    await env.DB
      .prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(eventId(), name, path, JSON.stringify(cleanEventProps(body.props)), new Date().toISOString(), sid)
      .run();
    // Rows older than 90 days are dead weight: sweep them occasionally rather
    // than on every insert.
    if (Math.random() < 0.02) {
      await env.DB
        .prepare("DELETE FROM shipsite_events WHERE occurred_at < ?")
        .bind(new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString())
        .run();
    }
  } catch (error) {
    console.error("events insert failed:", error);
    return jsonResponse({ ok: true, stored: false });
  }
  return jsonResponse({ ok: true });
}

// ---------------------------------------------------------------- router ---

export async function handleApi(request, env, url) {
  const path = url.pathname;
  const method = request.method;
  const route = `${method} ${path}`;
  const jobMatch = path.match(/^\/api\/stems\/jobs\/([^/]+)$/);

  try {
    if (path === "/api/auth/config" && method === "GET") return await authConfig(env);
    if (path === "/api/auth/google/start" && method === "GET") return await authStart(request, env, url);
    if (path === "/api/auth/google/callback" && method === "GET") return await authCallback(request, env, url);
    if (path === "/api/auth/me" && method === "GET") return await authMe(request, env);
    if (path === "/api/auth/logout") return await authLogout(request, env);

    if (path === "/api/pay/plan" && method === "GET") return await payPlan(request, env);
    if (path === "/api/pay/checkout" && method === "POST") return await payCheckoutPost(request, env, url);
    if (path === "/api/pay/checkout" && method === "GET") return await payCheckoutGet(request, env, url);
    if (path === "/api/pay/webhook" && method === "POST") return await payWebhook(request, env);
    if (path === "/api/pay/return" && method === "GET") return await payReturn(request, env, url);
    if (path === "/api/pay/portal" && method === "GET") return await payPortal(request, env, url);

    if (path === "/api/stems/separate" && method === "POST") return await stemsSeparate(request, env);
    if (jobMatch && method === "GET") return await stemsJob(request, env, url);

    if (path === "/api/_site/events" && method === "POST") return await recordEvent(request, env);
    if (path === "/api/_site/contact" && method === "POST") return await contact(request, env);

    return jsonResponse({ error: "not_found" }, 404);
  } catch (error) {
    console.error(`api ${route} failed:`, error);
    return jsonResponse({ error: "internal_error" }, 500);
  }
}
