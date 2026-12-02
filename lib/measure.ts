// The site's one event helper (owner-accounts.md, "Events"). Every event is
// reported three ways from here, at the moment it happens — never on page
// load for the tool events, and always through this one function:
//   1. pushed onto window.__shipsiteEvents (preview and production);
//   2. sent to the analytics platforms the page loaded (production only);
//   3. POSTed to this site's own Worker at /api/_site/events (sendBeacon, or
//      a keepalive fetch when the Beacon API is missing).
// This site measures in "aggregate" mode (runtimePrivacy.analytics in
// lib/site-config.json, stated word for word on the privacy page): anonymous
// counts — no sid is ever sent, and nothing is kept in the browser between
// visits.

export type EventProps = Record<string, string | number | boolean>;

type MeasureWindow = Window & {
  __shipsiteEvents?: { name: string; path: string; at: string }[];
  gtag?: (...args: unknown[]) => void;
  plausible?: (name: string, options?: { props?: EventProps }) => void;
  clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
};

const PRODUCTION = process.env.NEXT_PUBLIC_BUILD_ENV === "production";

// In-memory per page load, generated for the first task event. Never a
// cookie, sessionStorage, localStorage or any other cross-visit identifier.
let attemptIdValue = "";

export function taskAttemptId(): string {
  if (typeof window === "undefined") return "";
  if (!attemptIdValue) {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    attemptIdValue = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return attemptIdValue;
}

export function reportEvent(name: string, props: EventProps = {}): void {
  if (typeof window === "undefined") return;
  const path = window.location.pathname;
  const w = window as MeasureWindow;
  (w.__shipsiteEvents ??= []).push({ name, path, at: new Date().toISOString() });

  if (PRODUCTION) {
    try {
      w.gtag?.("event", name, props);
      w.plausible?.(name, { props });
      if (w.clarity) {
        w.clarity("event", name);
        w.clarity("set", "funnel_step", name);
      }
    } catch {
      // A broken tag must never break the visitor's action.
    }
  }

  const body = JSON.stringify({ name, path, props, sid: "" });
  try {
    if (typeof navigator.sendBeacon === "function") {
      navigator.sendBeacon("/api/_site/events", new Blob([body], { type: "application/json" }));
    } else {
      void fetch("/api/_site/events", { method: "POST", body, keepalive: true })
        .then((res) => res.body?.cancel())
        .catch(() => {});
    }
  } catch {
    // Measuring never competes with the visitor's action.
  }
}

// page_view: once per page view, with entrance: true when it opens a visit
// (the referrer is empty or another host, and the page was not a reload).
// Aggregate mode: no `returning` flag, nothing kept in the browser.
export function trackPageView(): void {
  if (typeof window === "undefined") return;
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  let entrance = nav?.type !== "reload";
  if (entrance && document.referrer) {
    try {
      entrance = new URL(document.referrer).host !== window.location.host;
    } catch {
      entrance = true;
    }
  }
  reportEvent("page_view", entrance ? { entrance: true } : {});
}
