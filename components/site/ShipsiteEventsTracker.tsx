"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { trackPageView } from "../../lib/analytics";

// Reports page_view through the site's one analytics helper (lib/analytics.ts)
// at the moment each page view happens, including client navigations.
// Renders nothing.
export default function ShipsiteEventsTracker() {
  const pathname = usePathname();
  useEffect(() => {
    trackPageView();
  }, [pathname]);
  return null;
}
