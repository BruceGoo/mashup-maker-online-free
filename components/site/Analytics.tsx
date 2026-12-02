"use client";

import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

type TagWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
};

// The owner's analytics tags (owner-accounts.md, "Analytics"): read from
// lib/site-config.json's analyticsTags key, so a new id goes live as data
// with no code change. Each platform loads only when the owner has it, and
// on the production site only — a preview counts nothing. The tags are
// appended as real script nodes from this effect; the component itself
// renders nothing.
export default function Analytics() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = siteConfig.analyticsTags;
    if (!tags) return;

    const addScript = (src: string, attrs: Record<string, string> = {}) => {
      const el = document.createElement("script");
      el.src = src;
      el.async = true;
      for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
      document.head.appendChild(el);
    };
    const w = window as TagWindow;

    if (tags.ga4) {
      // The standard GA4 bootstrap as ordinary code: queue first, then the tag.
      w.dataLayer = w.dataLayer ?? [];
      const gtag = (...args: unknown[]) => {
        w.dataLayer?.push(args);
      };
      w.gtag = gtag;
      gtag("js", new Date());
      gtag("config", tags.ga4);
      addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
    }

    if (tags.plausible?.src) {
      addScript(tags.plausible.src, { "data-domain": tags.plausible.domain });
    }

    if (tags.clarity) {
      if (!w.clarity) {
        const queue: unknown[] = [];
        const clarity = (...args: unknown[]) => {
          queue.push(args);
        };
        clarity.q = queue;
        w.clarity = clarity;
      }
      addScript(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
    }

    if (tags.cloudflare) {
      addScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }
  }, []);

  return null;
}
