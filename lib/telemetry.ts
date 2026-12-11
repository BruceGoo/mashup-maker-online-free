// Funnel telemetry: the site reports its own key events (visit, task_start,
// task_complete, export) to its own Worker, which stores them in D1.
// Failures are swallowed — telemetry must never break the page.

export function trackEvent(name: string, props?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  try {
    const body = JSON.stringify({
      name,
      path: window.location.pathname,
      props: props ?? {},
    });
    void fetch("/api/_site/events", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // never let telemetry break the page
  }
}

/** Fire an event at most once per tab session (survives client-side navigation). */
export function trackOnce(name: string, props?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  try {
    const key = `shipsite_once:${name}`;
    if (window.sessionStorage.getItem(key)) return;
    window.sessionStorage.setItem(key, "1");
  } catch {
    // no sessionStorage: still send — the server log tolerates repeats
  }
  trackEvent(name, props);
}
