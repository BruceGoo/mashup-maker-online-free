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
  sha256Hex,
  expiryMs,
  paymentsConfigured,
  stripeKeyFor,
  stripeMode,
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

// --------------------------------------------------------------- events ---
// One helper writes every event, at the moment it happens (owner-accounts.md,
// "Events"): it makes sure the table is there (and, for databases created
// before the column existed, adds shipsite_project_id), then inserts with the
// deployment's fixed project id. That id comes from the Worker var
// SHIPSITE_PROJECT_ID — never from a request, a payload or page props.
async function ensureEventsSchema(env) {
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS shipsite_events (id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT NOT NULL DEFAULT '', props TEXT, occurred_at TEXT NOT NULL, sid TEXT NOT NULL DEFAULT '', shipsite_project_id TEXT)",
  ).run();
  try {
    await env.DB.prepare("ALTER TABLE shipsite_events ADD COLUMN shipsite_project_id TEXT").run();
  } catch {
    // duplicate column name: the column is already there
  }
}

async function recordEvent(env, { name, path = "", props = {}, sid = "", id }) {
  await ensureEventsSchema(env);
  await env.DB
    .prepare(
      "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid, shipsite_project_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(id, name, path, JSON.stringify(props ?? {}), new Date().toISOString(), sid, env.SHIPSITE_PROJECT_ID ?? null)
    .run();
}

function newEventId(prefix) {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return prefix + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

// The Worker's own funnel events: written here where they happen, never
// accepted from a page. A recording failure must never turn the route that
// produced the event into an error (a webhook 500 makes the provider retry).
async function recordWorkerEvent(env, name, props = {}) {
  if (!env.DB) return;
  try {
    await recordEvent(env, { name, props, id: newEventId("evs_") });
  } catch (error) {
    console.error(`worker event ${name} failed:`, error);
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

// GET /api/auth/me: one contract for both sign-in paths. Rows written by the
// platform's sign-in bridge (lib/shipsite-auth.mjs) are found by the SHA-256
// hash of the shipsite_session cookie token; this site's legacy sessions keep
// signing in by their old mm_session token (= row id), so nobody loses their
// account when the bridge becomes bound later.
async function authMe(request, env) {
  if (!env.DB) return jsonResponse({ signedIn: false }, 401);
  const bridgeToken = getCookie(request, "shipsite_session");
  const legacyToken = getCookie(request, "mm_session");
  let row = null;
  if (bridgeToken) {
    row = await env.DB
      .prepare("SELECT token_hash, user_sub, user_email, account_email, expires_at FROM shipsite_sessions WHERE token_hash = ?")
      .bind(await sha256Hex(bridgeToken))
      .first()
      .catch(() => null);
  }
  if (!row && legacyToken) {
    row = await env.DB
      .prepare("SELECT user_sub, user_email, account_email, expires_at FROM shipsite_sessions WHERE id = ?")
      .bind(legacyToken)
      .first()
      .catch(() => null);
  }
  const expiresAt = expiryMs(row?.expires_at);
  if (!row || !Number.isFinite(expiresAt) || Date.now() >= expiresAt) return jsonResponse({ signedIn: false }, 401);
  const email = row.user_email ?? row.account_email ?? "";
  if (!email) return jsonResponse({ signedIn: false }, 401);
  const plan = await planFor(env, email);
  const active = planIsActive(plan);
  let identity = {};
  try {
    identity =
      (await env.DB
        .prepare("SELECT name, picture FROM shipsite_auth_identities WHERE user_sub = ?")
        .bind(row.user_sub)
        .first()) ?? {};
  } catch {
    identity = {}; // the bridge's identity table only exists once the bridge has signed someone in
  }
  return jsonResponse({
    signedIn: true,
    user: { email, name: identity.name ?? null, picture: identity.picture ?? null },
    plan: active ? plan.tier : "free",
    subscription: active,
  });
}

// POST/GET /api/auth/logout: delete the session row (bridge row by token hash,
// legacy row by id), clear the session cookie, the bridge's hint cookie and
// the legacy cookie, then answer 303 to / for a browser navigation and JSON
// for fetch.
async function authLogout(request, env) {
  const bridgeToken = getCookie(request, "shipsite_session");
  const legacyToken = getCookie(request, "mm_session");
  if (env.DB) {
    try {
      if (bridgeToken) {
        await env.DB
          .prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?")
          .bind(await sha256Hex(bridgeToken))
          .run();
      }
      if (legacyToken) {
        await env.DB.prepare("DELETE FROM shipsite_sessions WHERE id = ?").bind(legacyToken).run();
      }
    } catch (error) {
      console.error("logout row delete failed:", error);
    }
  }
  const cookies = [
    cookieHeader("shipsite_session", "", 0),
    cookieHeader("shipsite_session_hint", "", 0),
    clearSessionCookie(),
  ].join(", ");
  const isFetch = (request.headers.get("x-requested-with") ?? "").toLowerCase() === "fetch";
  if (isFetch || !wantsHtml(request)) {
    return jsonResponse({ ok: true }, 200, { "Set-Cookie": cookies });
  }
  return new Response(null, { status: 303, headers: { Location: "/", "Set-Cookie": cookies } });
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

// The pricing contract's paid tiers: one Stripe product per tier with one
// active price for the tier's amount and period, both tagged with this
// deployment's project id so QA and later runs can find them. Only this
// project's own tags match — another deployment's products are never touched.
const PAY_TIERS = [
  { tier: "pro", name: "Mashup Maker Pro (monthly)", amount: 900, interval: "month" },
  { tier: "pro-annual", name: "Mashup Maker Pro (yearly)", amount: 9000, interval: "year" },
];

async function stripeGet(path, key) {
  const res = await fetch(`https://api.stripe.com${path}`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  return res.json().catch(() => ({}));
}

async function stripePost(path, form, key) {
  const res = await fetch(`https://api.stripe.com${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form,
  });
  return res.json().catch(() => ({}));
}

// Payment setup path: find this project's own product and active price for
// each approved tier, creating the missing ones, so /api/pay/checkout always
// charges a real synced price id instead of ad-hoc price_data. A wrangler var
// (PAYMENT_PRICE_PRO / PAYMENT_PRICE_PRO_ANNUAL) wins when the deployment
// records one; otherwise the tier is looked up by its shipsite tags.
const priceCache = new Map();
async function ensureStripePrices(env) {
  const key = stripeKeyFor(env);
  const projectId = env.SHIPSITE_PROJECT_ID ?? "";
  if (!key || !projectId) return {};
  const cacheKey = `${stripeMode(key)}:${projectId}`;
  const cached = priceCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 5 * 60 * 1000) return cached.ids;
  const ids = {};
  let products = [];
  let after = null;
  do {
    const page = await stripeGet(`/v1/products?limit=100${after ? `&starting_after=${after}` : ""}`, key);
    const list = Array.isArray(page?.data) ? page.data : [];
    products = products.concat(list);
    after = page?.has_more ? list[list.length - 1]?.id ?? null : null;
  } while (after);
  for (const spec of PAY_TIERS) {
    const recorded = spec.tier === "pro" ? env.PAYMENT_PRICE_PRO : env.PAYMENT_PRICE_PRO_ANNUAL;
    if (recorded) {
      // A recorded price id is charged only after it still matches the
      // approved contract: active, amount, currency and billing interval.
      // A price recorded with the wrong period is never charged — the tier
      // falls through to the tagged lookup (or fails checkout).
      const price = await stripeGet(`/v1/prices/${encodeURIComponent(recorded)}`, key);
      if (
        price?.active !== false &&
        price?.unit_amount === spec.amount &&
        price?.currency === "usd" &&
        price?.recurring?.interval === spec.interval
      ) {
        ids[spec.tier] = recorded;
        continue;
      }
    }
    const product = products.find(
      (p) =>
        p.active !== false &&
        p.metadata?.shipsite_project_id === projectId &&
        p.metadata?.shipsite_tier_id === spec.tier
    );
    let priceId = null;
    if (product) {
      const prices = await stripeGet(`/v1/prices?active=true&limit=100&product=${encodeURIComponent(product.id)}`, key);
      priceId =
        (Array.isArray(prices?.data) ? prices.data : []).find(
          (pr) => pr.currency === "usd" && pr.unit_amount === spec.amount && pr.recurring?.interval === spec.interval
        )?.id ?? null;
    }
    if (!priceId) {
      let productId = product?.id ?? null;
      if (!productId) {
        const created = await stripePost(
          "/v1/products",
          new URLSearchParams({
            name: spec.name,
            "metadata[shipsite_project_id]": projectId,
            "metadata[shipsite_tier_id]": spec.tier,
          }),
          key
        );
        productId = created?.id ?? null;
      }
      if (productId) {
        const price = await stripePost(
          "/v1/prices",
          new URLSearchParams({
            currency: "usd",
            unit_amount: String(spec.amount),
            product: productId,
            "recurring[interval]": spec.interval,
          }),
          key
        );
        priceId = price?.id ?? null;
      }
    }
    if (priceId) ids[spec.tier] = priceId;
  }
  priceCache.set(cacheKey, { ids, at: Date.now() });
  return ids;
}

async function payStatus(env) {
  const key = stripeKeyFor(env);
  const keysBound = Boolean(env.PAYMENT_PROVIDER && key);
  const mode = keysBound ? stripeMode(key) : "test";
  const products = keysBound ? await ensureStripePrices(env) : {};
  return jsonResponse({
    keysBound,
    mode,
    project: env.SHIPSITE_PROJECT_ID ?? null,
    products,
  });
}

// Stripe checkout creation; only reachable once the owner connects the payment
// platform. The session charges the tier's own synced price id.
//
// An opaque order is persisted BEFORE the redirect, bound to the signed-in
// buyer, this project, the tier, its period and the approved amount. The same
// order_id rides on the checkout session's metadata, on the subscription's and
// (on any one-off payment session) the payment intent's, so fulfillment and
// the return path match the provider object back to the persisted order
// instead of inferring the buyer from the last pending row.
async function persistOrder(env, orderId, email, spec) {
  if (!env.DB) return;
  await env.DB
    .prepare(
      `CREATE TABLE IF NOT EXISTS shipsite_orders (
         order_id TEXT PRIMARY KEY,
         shipsite_project_id TEXT,
         account_email TEXT,
         tier TEXT,
         interval TEXT,
         amount_usd INTEGER,
         currency TEXT,
         provider TEXT,
         mode TEXT,
         status TEXT,
         created_at INTEGER
       )`,
    )
    .run();
  await env.DB
    .prepare(
      "INSERT INTO shipsite_orders (order_id, shipsite_project_id, account_email, tier, interval, amount_usd, currency, provider, mode, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'usd', 'stripe', ?, 'pending', ?)",
    )
    .bind(
      orderId,
      env.SHIPSITE_PROJECT_ID ?? "",
      email ?? "",
      spec.tier,
      spec.interval,
      spec.amount,
      isProduction(env) ? "live" : "test",
      Date.now(),
    )
    .run();
}

async function createCheckout(request, env, url, plan) {
  const prices = await ensureStripePrices(env);
  const priceId = prices[plan] ?? null;
  if (!priceId) return null;
  const spec = PAY_TIERS.find((t) => t.tier === plan) ?? null;
  if (!spec) return null;
  const email = await sessionEmail(env, request);
  const projectId = env.SHIPSITE_PROJECT_ID ?? "";
  const orderId = `ord_${crypto.randomUUID().replace(/-/g, "")}`;
  await persistOrder(env, orderId, email, spec);
  const form = new URLSearchParams();
  form.set("mode", "subscription");
  form.set("success_url", `${url.origin}/api/pay/return?status=success`);
  form.set("cancel_url", `${url.origin}/pricing/?checkout=cancelled`);
  form.set("line_items[0][quantity]", "1");
  form.set("line_items[0][price]", priceId);
  for (const key of ["metadata", "subscription_data[metadata]"]) {
    form.set(`${key}[shipsite_plan]`, plan);
    form.set(`${key}[shipsite_project_id]`, projectId);
    form.set(`${key}[shipsite_tier_id]`, plan);
    form.set(`${key}[order_id]`, orderId);
  }
  // Stripe rejects payment_intent_data on subscription-mode sessions, so the
  // intent's metadata is only set on one-off payment sessions (this site
  // sells subscriptions today, but the order binding travels either way).
  if (form.get("mode") === "payment") {
    form.set("payment_intent_data[metadata][order_id]", orderId);
    form.set("payment_intent_data[metadata][shipsite_project_id]", projectId);
    form.set("payment_intent_data[metadata][shipsite_tier_id]", plan);
  }
  if (email) {
    form.set("customer_email", email);
    form.set("subscription_data[metadata][account_email]", email);
  }
  const session = await stripePost("/v1/checkout/sessions", form, stripeKeyFor(env));
  return session ? { session, orderId } : null;
}

async function payCheckoutPost(request, env, url) {
  const email = await sessionEmail(env, request);
  if (!email) return jsonResponse({ error: "unauthenticated" }, 401);
  if (!paymentsConfigured(env)) return jsonResponse({ error: "payments_not_set_up" }, 503);
  const body = await readJson(request);
  const plan = body.plan === "pro" || body.plan === "pro-annual" ? body.plan : null;
  if (!plan) return jsonResponse({ error: "unknown_plan" }, 400);
  const checkout = await createCheckout(request, env, url, plan);
  const session = checkout?.session ?? null;
  if (!session?.url) {
    await recordWorkerEvent(env, "checkout_error", { reason: "other", test: !isProduction(env) });
    return jsonResponse({ error: "checkout_failed" }, 502);
  }
  await recordWorkerEvent(env, "checkout_started", {
    plan_id: plan,
    order_id: checkout.orderId ?? session.id ?? null,
    provider: "stripe",
    test: !isProduction(env),
  });
  return jsonResponse({ url: session.url, id: session.id, orderId: checkout.orderId });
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
  const checkout = await createCheckout(request, env, url, plan);
  const session = checkout?.session ?? null;
  if (!session?.url) {
    await recordWorkerEvent(env, "checkout_error", { reason: "other", test: preview });
    return humanPage({
      title: "Checkout could not start",
      heading: "Checkout could not start",
      message: "The checkout could not be created just now — please try again in a minute.",
      links: SITE_LINKS,
      preview,
    });
  }
  await recordWorkerEvent(env, "checkout_started", {
    plan_id: plan,
    order_id: checkout.orderId ?? session.id ?? null,
    provider: "stripe",
    test: preview,
  });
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
  // Stripe's canonical secret name first; the legacy name stays as a fallback
  // so an existing deployment keeps verifying. Registered at the live site's
  // own /api/pay/webhook when the site starts selling (site setup rules).
  const webhookSecret = env.STRIPE_WEBHOOK_SECRET ?? env.PAYMENT_WEBHOOK_SECRET;
  if (!webhookSecret) return jsonResponse({ error: "payments_not_set_up" }, 503);
  const body = await request.text();
  const signature = request.headers.get("stripe-signature") ?? "";
  const parts = Object.fromEntries(
    signature.split(",").map((piece) => piece.split("="))
  );
  if (!parts.t || !parts.v1 || (await hmacHex(webhookSecret, `${parts.t}.${body}`)) !== parts.v1) {
    return jsonResponse({ error: "invalid_signature" }, 400);
  }
  let event;
  try {
    event = JSON.parse(body);
  } catch {
    return jsonResponse({ error: "invalid_payload" }, 400);
  }
  try {
    const result = await fulfillStripeEvent(event, env);
    if (!result) return jsonResponse({ error: "fulfillment_failed" }, 500);
    return jsonResponse(result);
  } catch (error) {
    console.error("webhook fulfillment failed:", error);
    return jsonResponse({ error: "fulfillment_failed" }, 500);
  }
}

// Shared fulfillment for both signed entry points: /api/pay/webhook above
// (verified there against STRIPE_WEBHOOK_SECRET, with PAYMENT_WEBHOOK_SECRET
// as the legacy fallback) and /api/pay/relay (verified by the platform's
// relay module against OWNER_RELAY_SECRET). The event arrives ALREADY
// VERIFIED — no Stripe-Signature or OWNER_RELAY_SECRET check happens here.
// Deduped by Stripe event id across both entry points (shipsite_processed_events
// here, shipsite_relay_events for the relay module's own replay guard) and by
// order: a persisted shipsite_orders row moves pending -> paid exactly once,
// keyed by the checkout's order_id metadata — never inferred from a pending
// row. Returns { received: true } only after every DB write has committed;
// throws (or returns false) so the caller can ask the provider to retry.
export async function fulfillStripeEvent(event, env) {
  if (!event || typeof event.id !== "string" || !event.type) return false;
  const db = env.DB;
  if (db) {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS shipsite_processed_events (
           event_id TEXT PRIMARY KEY,
           event_type TEXT NOT NULL,
           processed_at_ms INTEGER NOT NULL
         )`
      )
      .run();
    const seen =
      (await db.prepare("SELECT event_id FROM shipsite_processed_events WHERE event_id = ?").bind(event.id).first().catch(() => null)) ??
      (await db.prepare("SELECT event_id FROM shipsite_relay_events WHERE event_id = ?").bind(event.id).first().catch(() => null));
    if (seen) return { received: true, duplicate: true };
  }
  const obj = event.data?.object ?? {};
  const orderId = obj.metadata?.order_id ?? null;

  // Funnel events are recorded here, at the moment they happen, with the
  // deployment's fixed project id (owner-accounts.md, "Events") — never from
  // the provider payload beyond the amounts the contract names.
  if (event.type === "checkout.session.completed") {
    const amountUsd = typeof obj.amount_total === "number" ? obj.amount_total / 100 : null;
    const plan = obj.metadata?.shipsite_plan ?? obj.metadata?.plan ?? "pro";
    await recordWorkerEvent(env, "checkout_completed", {
      plan,
      amount_usd: amountUsd,
      order_id: orderId ?? obj.id ?? null,
      test: !isProduction(env),
    });
    if (obj.payment_status === "paid" || obj.status === "complete") {
      await recordWorkerEvent(env, "purchase", {
        plan,
        amount_usd: amountUsd,
        order_id: orderId ?? obj.id ?? null,
        test: !isProduction(env),
      });
    }
  } else if (event.type === "charge.refunded") {
    const amountUsd = typeof obj.amount_refunded === "number" ? obj.amount_refunded / 100 : null;
    await recordWorkerEvent(env, "refund", {
      amount_usd: amountUsd,
      order_id: orderId ?? obj.id ?? null,
      test: !isProduction(env),
    });
  }
  const email = obj.metadata?.account_email ?? obj.customer_email ?? obj.customer_details?.email;
  if (email && db) {
    if (
      event.type === "checkout.session.completed" ||
      event.type === "customer.subscription.created" ||
      event.type === "customer.subscription.updated"
    ) {
      const active = ["active", "trialing", "past_due"].includes(obj.status);
      await db
        .prepare(
          `INSERT INTO shipsite_subscriptions (account_email, tier, status, renews_at)
           VALUES (?, 'pro', ?, ?)
           ON CONFLICT (account_email)
           DO UPDATE SET tier = 'pro', status = excluded.status, renews_at = excluded.renews_at`
        )
        .bind(email, active ? obj.status : "canceled", obj.current_period_end ? obj.current_period_end * 1000 : null)
        .run();
    } else if (event.type === "customer.subscription.deleted") {
      await db
        .prepare("UPDATE shipsite_subscriptions SET tier = 'free', status = 'canceled' WHERE account_email = ?")
        .bind(email)
        .run();
    }
  }
  // The order's own business effect, bound to the order persisted before the
  // redirect: grant once, refuse mismatches by construction (a refunded or
  // already-settled order is never granted again).
  if (db && orderId) {
    if (event.type === "checkout.session.completed" && (obj.payment_status === "paid" || obj.status === "complete")) {
      await db.prepare("UPDATE shipsite_orders SET status = 'paid' WHERE order_id = ? AND status = 'pending'").bind(orderId).run();
    } else if (event.type === "charge.refunded") {
      await db.prepare("UPDATE shipsite_orders SET status = 'refunded' WHERE order_id = ? AND status = 'paid'").bind(orderId).run();
    }
  }
  // Receipts are written only after the business writes above have committed,
  // so a failed run leaves no receipt and the provider's retry re-runs it.
  if (db) {
    const now = Date.now();
    await db
      .prepare("INSERT OR IGNORE INTO shipsite_processed_events (event_id, event_type, processed_at_ms) VALUES (?, ?, ?)")
      .bind(event.id, event.type, now)
      .run();
    await db
      .prepare("INSERT OR IGNORE INTO shipsite_relay_events (event_id, event_type, processed_at_ms) VALUES (?, ?, ?)")
      .bind(event.id, event.type, now)
      .run();
  }
  return { received: true };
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
    headers: { Authorization: `Bearer ${stripeKeyFor(env)}` },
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
      Authorization: `Bearer ${stripeKeyFor(env)}`,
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

// ---------------------------------------------------------------- events ---

const EVENT_NAMES = new Set([
  "page_view",
  "task_start",
  "task_complete",
  "export",
  "free_limit_hit",
  "paywall_shown",
]);
// A payment a page claims is no payment: these names are recorded by the
// Worker itself where they happen, never accepted from a page (2026-12-03).
const WORKER_ONLY_EVENTS = new Set(["purchase", "refund", "checkout_started", "checkout_completed"]);

async function eventsPost(request, env) {
  const body = await readJson(request);
  const name = typeof body.name === "string" ? body.name : "";
  if (!EVENT_NAMES.has(name)) return jsonResponse({ error: "unknown_event" }, 400);
  if (WORKER_ONLY_EVENTS.has(name)) return jsonResponse({ error: "worker_only_event" }, 400);
  const path = typeof body.path === "string" ? body.path.slice(0, 200) : "";
  const props = body.props && typeof body.props === "object" && !Array.isArray(body.props) ? body.props : {};
  const sid = typeof body.sid === "string" ? body.sid.slice(0, 64) : "";
  // One helper writes the event, stamping shipsite_project_id from the
  // Worker's fixed var — never from the request body.
  await recordEvent(env, { name, path, props, sid, id: newEventId("evt_") });
  return jsonResponse({ ok: true });
}

// Real, count-only proof for the pricing page: how many free mixes actually
// finished in the last 7 days. No names, no sessions — one number from the
// same event log the funnel reads.
async function statsGet(env) {
  await ensureEventsSchema(env);
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const row = await env.DB
    .prepare("SELECT COUNT(*) AS n FROM shipsite_events WHERE name = 'task_complete' AND occurred_at >= ?")
    .bind(cutoff)
    .first();
  return jsonResponse({ ok: true, mashups7d: Number(row?.n ?? 0) });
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
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const msgId = "msg_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  await quotaBump(env, { visitorId: id, route: CONTACT_ROUTE, period });
  // The remote D1 schema stores each message as a JSON payload with the page
  // path it came from, not as bare email/message columns.
  const pagePath = typeof body.path === "string" ? body.path.slice(0, 200) : "/contact/";
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 200) : "";
  const payload = JSON.stringify({ name, email, message });
  await env.DB
    .prepare("INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)")
    .bind(msgId, pagePath, payload, Date.now())
    .run();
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
    if (path === "/api/pay/status" && method === "GET") return await payStatus(env);
    if (path === "/api/pay/checkout" && method === "POST") return await payCheckoutPost(request, env, url);
    if (path === "/api/pay/checkout" && method === "GET") return await payCheckoutGet(request, env, url);
    if (path === "/api/pay/webhook" && method === "POST") return await payWebhook(request, env);
    if (path === "/api/pay/return" && method === "GET") return await payReturn(request, env, url);
    if (path === "/api/pay/portal" && method === "GET") return await payPortal(request, env, url);

    if (path === "/api/stems/separate" && method === "POST") return await stemsSeparate(request, env);
    if (jobMatch && method === "GET") return await stemsJob(request, env, url);

    if (path === "/api/_site/contact" && method === "POST") return await contact(request, env);
    if (path === "/api/_site/events" && method === "POST") return await eventsPost(request, env);
    if (path === "/api/_site/stats" && method === "GET") return await statsGet(env);

    return jsonResponse({ error: "not_found" }, 404);
  } catch (error) {
    console.error(`api ${route} failed:`, error);
    return jsonResponse({ error: "internal_error" }, 500);
  }
}
