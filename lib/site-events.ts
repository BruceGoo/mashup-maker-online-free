"use client";

// The site's measurement: one helper the whole site reports through.
// Spec: .shipsite/plan/owner-accounts.md, sections "Analytics" and "Events".
// Every event goes through track(): it appends to window.__shipsiteEvents
// (the page's own event record, never sent anywhere else), forwards to the
// analytics platforms the site loads (production only) and posts one row to
// POST /api/_site/events at the moment the event happens — never on page
// load. The site launches free first, so no checkout control exists and the
// client never reports checkout_* / purchase / refund: those rows the Worker
// writes itself at the moment each happens (memory 2026-12-03).
import siteConfig from "./site-config.json";

type EventProps = Record<string, string | number | boolean | null | undefined>;

type AnalyticsTags = {
  gtag?: { id?: string; src?: string };
  plausible?: { src?: string };
  clarity?: { id?: string; src?: string };
};

declare global {
  interface Window {
    __shipsiteEvents?: { name: string; path: string; at: number }[];
    dataLayer?: unknown[];
    plausible?: (name: string, options?: { props?: EventProps }) => void;
    gtag?: (...args: unknown[]) => void;
    clarity?: (...args: unknown[]) => void;
  }
}

const EVENTS_ROUTE = "/api/_site/events";

function analyticsTags(): AnalyticsTags {
  return (siteConfig as { analyticsTags?: AnalyticsTags }).analyticsTags ?? {};
}

function isProduction(): boolean {
  return process.env.NEXT_PUBLIC_BUILD_ENV === "production";
}

function nowPath(): string {
  return window.location.pathname + window.location.search;
}

// Loads the owner's analytics platforms the site is configured with, on the
// production site only and never on a preview. With no platforms configured
// (analyticsTags empty) this loads nothing.
export function loadAnalytics(): void {
  if (typeof window === "undefined" || !isProduction()) return;
  const tags = analyticsTags();
  const injected = (window as { __shipsiteAnalyticsLoaded?: boolean }).__shipsiteAnalyticsLoaded;
  if (injected) return;
  (window as { __shipsiteAnalyticsLoaded?: boolean }).__shipsiteAnalyticsLoaded = true;
  const addScript = (src: string) => {
    const el = document.createElement("script");
    el.src = src;
    el.async = true;
    document.head.appendChild(el);
  };
  if (tags.gtag?.id) {
    addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.gtag.id)}`);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer!.push(args);
    };
    window.gtag("js", new Date());
    window.gtag("config", tags.gtag.id);
  }
  if (tags.plausible?.src) addScript(tags.plausible.src);
  if (tags.clarity?.id) {
    addScript(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity.id)}`);
  }
}

function forwardToAnalytics(name: string, props: EventProps): void {
  if (!isProduction()) return;
  const tags = analyticsTags();
  if (tags.gtag?.id && typeof window.gtag === "function") {
    window.gtag("event", name, props ?? {});
  }
  if (tags.plausible?.src && typeof window.plausible === "function") {
    window.plausible(name, { props: props ?? {} });
  }
  if (tags.clarity?.id && typeof window.clarity === "function") {
    window.clarity("event", name);
    window.clarity("set", "funnel_step", name);
  }
}

// The one funnel entry point: report an event the moment it happens.
export function track(name: string, props: EventProps = {}): void {
  if (typeof window === "undefined") return;
  const path = nowPath();
  const at = Date.now();
  (window.__shipsiteEvents ??= []).push({ name, path, at });
  forwardToAnalytics(name, props);
  // Aggregate consent mode (the site asks for no cookies): rows carry no
  // per-visitor session id, so sid stays empty.
  const payload = JSON.stringify({ name, path, props, sid: "" });
  try {
    if (navigator.sendBeacon && navigator.sendBeacon(EVENTS_ROUTE, new Blob([payload], { type: "application/json" }))) {
      return;
    }
  } catch {
    // Fall through to fetch.
  }
  void fetch(EVENTS_ROUTE, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
    keepalive: true,
  }).catch(() => {});
}

// page_view, on every route view: entrance opens a visit (a fresh navigation
// whose referrer, if any, is another site — not a reload), and carries where
// the visit came from.
let reportedAView = false;

export function trackPageView(pathname: string): void {
  if (typeof window === "undefined") return;
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  const reloaded = nav?.type === "reload";
  let fromSameSite = false;
  try {
    fromSameSite = Boolean(document.referrer) && new URL(document.referrer).host === window.location.host;
  } catch {
    fromSameSite = false;
  }
  const entrance = !reportedAView && !reloaded && !fromSameSite;
  reportedAView = true;
  const props: EventProps = { entrance };
  if (entrance) {
    if (document.referrer) props.referrer = document.referrer.slice(0, 200);
    const utm = new URLSearchParams(window.location.search).get("utm_source");
    if (utm) props.utm_source = utm.slice(0, 100);
  }
  void pathname; // the route is read from the address bar at report time
  track("page_view", props);
}
