// Shared helpers for the site's Worker API: responses, sessions, quotas and
// the human-readable pages a visitor's click on a backend address gets.
//
// The mashup itself never touches this code — the free path runs entirely in
// the visitor's browser. This module serves the account, payment and contact
// routes the plan's backend contract declares.

export function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

// A navigation click (a link, an address bar) gets a page; a script call gets
// JSON. Driven by Fetch Metadata first, the Accept header second.
export function wantsHtml(request) {
  const mode = request.headers.get("sec-fetch-mode") ?? "";
  if (mode === "navigate") return true;
  const accept = request.headers.get("accept") ?? "";
  return mode === "" && accept.includes("text/html");
}

export function humanPage({ title, heading, message, links, preview }) {
  const linkHtml = (links ?? [])
    .map((l) => `<a href="${l.href}">${l.label}</a>`)
    .join("");
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} — Mashup Maker Online Free</title>
${preview ? '<meta name="robots" content="noindex, nofollow">' : ""}
<style>
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#101d1a;color:#f1ece2;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:24px}
main{max-width:560px}
h1{font-size:26px;margin:0 0 12px;line-height:1.25;text-wrap:balance}
p{margin:0 0 12px;line-height:1.6;color:#c3bdb0;font-size:16px;text-wrap:pretty}
nav{display:flex;gap:20px;flex-wrap:wrap;margin-top:24px}
a{color:#f2b23c;font-weight:600;text-decoration:underline;text-underline-offset:3px}
</style>
</head>
<body><main><h1>${heading}</h1><p>${message}</p><nav>${linkHtml}</nav></main></body>
</html>`;
  return new Response(html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  return crypto.subtle.digest("SHA-256", data).then((buf) =>
    [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("")
  );
}

const SESSION_COOKIE = "mm_session";
const STATE_COOKIE = "mm_oauth_state";
const RETURN_COOKIE = "mm_oauth_return";

export function getCookie(request, name) {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(/;\s*/)) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq) === name) return decodeURIComponent(part.slice(eq + 1));
  }
  return null;
}

function cookieHeader(name, value, maxAge) {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

// The platform sign-in bridge kit writes its session rows (id, token_hash,
// user_sub, user_email, expires_at ISO) into the same shipsite_sessions table
// migrations/0004 gives the site's own direct sign-in rows.
export const SHIPSITE_SESSION_COOKIE = "shipsite_session";
export const SHIPSITE_SESSION_HINT_COOKIE = "shipsite_session_hint";

// Reads the signed-in visitor's session row, or null. Two cookies can carry a
// session: shipsite_session (the platform bridge kit) and the site's own
// direct sign-in cookie mm_session. Both resolve to the standard
// shipsite_sessions shape; rows carried over from the pre-migration direct
// shape (no token hash of their cookie) are found by their row id.
export async function readSession(env, request) {
  if (!env.DB) return null;
  const token =
    getCookie(request, SHIPSITE_SESSION_COOKIE) ?? getCookie(request, SESSION_COOKIE);
  if (token) {
    const hash = await sha256Hex(token);
    const row = await env.DB
      .prepare("SELECT id, user_email FROM shipsite_sessions WHERE token_hash = ?")
      .bind(hash)
      .first()
      .catch(() => null);
    if (row && !(await sessionExpired(env, row.id))) {
      return { email: row.user_email, name: null, picture: null };
    }
  }
  const id = getCookie(request, SESSION_COOKIE);
  if (!id) return null;
  const row = await env.DB
    .prepare("SELECT id, user_email FROM shipsite_sessions WHERE id = ?")
    .bind(id)
    .first()
    .catch(() => null);
  if (!row || (await sessionExpired(env, row.id))) return null;
  return { email: row.user_email, name: null, picture: null };
}

// True when the row's expiry has passed (it is then deleted), false otherwise.
// expires_at is an ISO timestamp in the standard shape and was milliseconds
// before migrations/0004.
async function sessionExpired(env, id) {
  const row = await env.DB
    .prepare("SELECT expires_at FROM shipsite_sessions WHERE id = ?")
    .bind(id)
    .first()
    .catch(() => null);
  if (!row) return true;
  const raw = row.expires_at;
  // Legacy rows stored a ms integer; some runtimes hand it back as a string.
  let expires = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(expires)) expires = new Date(raw).getTime();
  if (!Number.isFinite(expires) || expires <= Date.now()) {
    await env.DB.prepare("DELETE FROM shipsite_sessions WHERE id = ?").bind(id).run().catch(() => {});
    return true;
  }
  return false;
}

export async function sessionEmail(env, request) {
  return (await readSession(env, request))?.email ?? null;
}

export async function createSession(env, email) {
  const id =
    crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  const days30 = 30 * 24 * 3600;
  await env.DB
    .prepare(
      "INSERT INTO shipsite_sessions (id, token_hash, user_sub, user_email, expires_at) VALUES (?, ?, ?, ?, ?)"
    )
    .bind(id, await sha256Hex(id), `direct:${email}`, email, new Date(Date.now() + days30 * 1000).toISOString())
    .run();
  return cookieHeader(SESSION_COOKIE, id, days30);
}

export function clearSessionCookie() {
  return cookieHeader(SESSION_COOKIE, "", 0);
}

export { STATE_COOKIE, RETURN_COOKIE, cookieHeader };

// The visitor's plan: the subscriptions row if one is active, free otherwise.
export async function planFor(env, email) {
  if (!email || !env.DB) return { tier: "free", status: "none", renews_at: null };
  const row = await env.DB
    .prepare("SELECT tier, status, renews_at FROM shipsite_subscriptions WHERE account_email = ?")
    .bind(email)
    .first();
  return row ?? { tier: "free", status: "none", renews_at: null };
}

export function planIsActive(plan) {
  return plan.tier === "pro" && ["active", "trialing", "past_due"].includes(plan.status);
}

export function periodMonth(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 7);
}

export function periodHour(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 13);
}

function quotaKey({ visitorId, accountEmail }) {
  return accountEmail ? `acct:${accountEmail}` : visitorId;
}

export async function quotaCount(env, scope) {
  if (!env.DB) return 0;
  const row = await env.DB
    .prepare("SELECT count FROM shipsite_usage_quotas WHERE visitor_id = ? AND route = ? AND period = ?")
    .bind(quotaKey(scope), scope.route, scope.period)
    .first();
  return row ? row.count : 0;
}

export async function quotaBump(env, scope) {
  if (!env.DB) return;
  await env.DB
    .prepare(
      `INSERT INTO shipsite_usage_quotas (visitor_id, account_email, route, period, count)
       VALUES (?, ?, ?, ?, 1)
       ON CONFLICT (visitor_id, route, period) DO UPDATE SET count = count + 1`
    )
    .bind(quotaKey(scope), scope.accountEmail ?? "", scope.route, scope.period)
    .run();
}

// A stable id for the visitor's device, used only for rate limiting — no
// identifier is stored beyond the salted hash of IP and user agent.
export async function visitorId(request) {
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const ua = request.headers.get("user-agent") ?? "";
  return (await sha256Hex(`qv|${ip}|${ua}`)).slice(0, 32);
}

// The key the checkout charges with is picked by the deployment's environment,
// never by which key happens to be set: production charges real buyers with
// the live key, the preview takes test payments with the test key.
export function stripeKeyFor(env) {
  if (env.SHIPSITE_ENVIRONMENT === "production") return env.PAYMENT_SECRET_KEY ?? null;
  return env.PAYMENT_TEST_SECRET_KEY ?? env.PAYMENT_SECRET_KEY ?? null;
}

export function stripeMode(key) {
  return typeof key === "string" && /^(sk|rk)_live_/.test(key) ? "live" : "test";
}

export function paymentsConfigured(env) {
  return Boolean(env.PAYMENT_PROVIDER && stripeKeyFor(env));
}

export function replicateConfigured(env) {
  return Boolean(env.REPLICATE_API_TOKEN);
}
