"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { trackEvent } from "../../lib/telemetry";

// One page_view per path; the first view of a tab carries entrance: true.
export default function Telemetry() {
  const pathname = usePathname();
  const last = useRef("");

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
