// The site's one analytics helper: every event the site reports goes through
// trackEvent, at the moment it happens (never fired merely because a page
// loaded, except page_view itself, whose moment IS the view). Three ways,
// per the plan's measurement contract:
//   1. window.__shipsiteEvents — the browser-visible event record (always);
//   2. the analytics platforms named in lib/site-config.json analyticsTags
//      (production only, and only ids the owner has connected — none yet);
//   3. POST /api/_site/events on the site's own Worker (preview and
//      production), which stores one anonymous row in its shipsite_events
//      D1 table (id "evt_" + 16 hex generated Worker-side).
// Analytics run in aggregate mode (lib/site-config.json runtimePrivacy
// .analytics === "aggregate"): no visitor id, no browser storage, nothing
// persistent in the browser, and session ids are never sent.

import { siteConfig } from "./site-config";

export type EventProps = Record<string, string | number | boolean | undefined>;

type EventRecord = { name: string; path: string; at: string; props?: EventProps };

type ShipsiteWindow = Window & {
  __shipsiteEvents?: EventRecord[];
  gtag?: (...args: unknown[]) => void;
};

let attemptCounter = 0;
let currentAttempt = "";
let lastTrackedView: string | null = null;

// The funnel spec: attempt_id is in-memory per page load — a task's first
// start opens attempt 1, a later start on the same page load is its retry.
export function nextAttempt(): { attempt_id: string; retry: boolean } {
  attemptCounter += 1;
  currentAttempt = `a${Date.now().toString(36)}-${attemptCounter}`;
  return { attempt_id: currentAttempt, retry: attemptCounter > 1 };
}

// The attempt task_start opened, for task_complete, task_error and export on
// the same page load ("" before the first start).
export function currentAttemptId(): string {
  return currentAttempt;
}

function analyticsMode(): string {
  const privacy = (siteConfig as { runtimePrivacy?: { analytics?: string } }).runtimePrivacy;
  return privacy?.analytics ?? "aggregate";
}

function analyticsTags(): Record<string, string> {
  const tags = (siteConfig as { analyticsTags?: Record<string, string> }).analyticsTags;
  return tags && typeof tags === "object" ? tags : {};
}

function isProduction(): boolean {
  const host = window.location.hostname;
  return !/\.workers\.dev$/.test(host) && host !== "localhost" && host !== "127.0.0.1";
}

function sessionId(): string {
  let sid = sessionStorage.getItem("shipsite-sid");
  if (!sid) {
    sid = crypto.randomUUID();
    sessionStorage.setItem("shipsite-sid", sid);
  }
  return sid;
}

function forwardToPlatforms(name: string, props: EventProps): void {
  const tags = analyticsTags();
  if (isProduction() && typeof tags.gtag === "string" && tags.gtag) {
    (window as ShipsiteWindow).gtag?.("event", name, { ...props });
  }
}

function sendToWorker(name: string, path: string, props: EventProps): void {
  const payload: Record<string, unknown> = { name, path, props };
  // Aggregate mode: no session id ever leaves the browser.
  if (analyticsMode() === "session") payload.sid = sessionId();
  const body = JSON.stringify(payload);
  try {
    if (typeof navigator.sendBeacon === "function") {
      const queued = navigator.sendBeacon("/api/_site/events", new Blob([body], { type: "application/json" }));
      if (queued) return;
    }
  } catch {
    // fall through to fetch
  }
  // The contract's fetch fallback: the response body must be cancelled, so a
  // fire-and-forget send never holds the connection open.
  try {
    fetch("/api/_site/events", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
    })
      .then((r) => {
        void r.body?.cancel();
      })
      .catch(() => {
        // the browser-visible record above still holds the event
      });
  } catch {
    // the browser-visible record above still holds the event
  }
}

export function trackEvent(name: string, props: EventProps = {}): void {
  if (typeof window === "undefined") return;
  const path = window.location.pathname;
  const record: EventRecord = { name, path, at: new Date().toISOString(), props };
  const w = window as ShipsiteWindow;
  w.__shipsiteEvents = w.__shipsiteEvents ?? [];
  w.__shipsiteEvents.push(record);
  if (w.__shipsiteEvents.length > 100) w.__shipsiteEvents.splice(0, w.__shipsiteEvents.length - 100);
  forwardToPlatforms(name, props);
  sendToWorker(name, path, props);
}

// page_view, through the same helper, at the moment each page view happens
// (including client navigations), with {entrance: true} when the view opens
// a visit: no referrer or another host, and not a reload.
export function trackPageView(): void {
  if (typeof window === "undefined") return;
  const path = window.location.pathname;
  if (path === lastTrackedView) return;
  lastTrackedView = path;
  let entrance = false;
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  if (nav?.type !== "reload") {
    const ref = document.referrer;
    if (!ref) {
      entrance = true;
    } else {
      try {
        entrance = new URL(ref).host !== window.location.host;
      } catch {
        entrance = true;
      }
    }
  }
  trackEvent("page_view", entrance ? { entrance: true } : {});
}
