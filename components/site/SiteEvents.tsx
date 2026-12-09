"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { loadAnalytics, trackPageView } from "../../lib/site-events";

// The site's own measurement mount (owner-accounts.md "Events"): it fires
// page_view once per route view and loads the owner's analytics platforms on
// the production site only. Renders nothing.
export default function SiteEvents() {
  const pathname = usePathname();
  useEffect(() => {
    loadAnalytics();
    trackPageView(pathname || "/");
  }, [pathname]);
  return null;
}
