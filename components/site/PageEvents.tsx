"use client";

import { useEffect } from "react";
import { trackPageView } from "@/lib/measure";

// page_view, once per page view, at the moment the page is seen — with
// entrance: true when it opens a visit (referrer empty or another host, and
// not a reload). The site's links are plain anchors, so every page view is a
// full document load and this effect runs once for it.
export default function PageEvents() {
  useEffect(() => {
    trackPageView();
  }, []);

  return null;
}
