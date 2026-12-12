"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { trackEvent } from "../../lib/telemetry";
import { installShipsiteFunnel } from "../../lib/shipsite-funnel";

// One page_view per path; the first view of a tab carries entrance: true.
export default function Telemetry() {
  const pathname = usePathname();
  const last = useRef("");

  // The selling funnel's one delegate (paywall_shown / cta_click from the
  // data-shipsite-paywall and data-shipsite-cta marks). The kit's SiteEvents
  // is not mounted on this site's layout, so the site installs the delegate
  // itself, once, here — the first install on a page wins.
  useEffect(() => {
    try {
      installShipsiteFunnel((name, props) => trackEvent(name, props));
    } catch {
      // never let telemetry break the page
    }
  }, []);

  useEffect(() => {
    if (!pathname || last.current === pathname) return;
    last.current = pathname;
    let entrance = false;
    try {
      if (!sessionStorage.getItem("shipsite-entrance")) {
        sessionStorage.setItem("shipsite-entrance", "1");
        entrance = true;
      }
    } catch {
      // storage blocked: record the view without the entrance flag
    }
    trackEvent("page_view", { entrance });
  }, [pathname]);

  return null;
}
