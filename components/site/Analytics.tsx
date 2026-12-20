"use client";

import { useEffect } from "react";
import { siteConfig } from "../../lib/site-config";

/** The owner's measurement tags, kept current by Shipsite in lib/site-config.json. */
type AnalyticsTags = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
  }
}

// Renders nothing: on the production build only it reads siteConfig.analyticsTags
// and appends each configured vendor's script to the document head. The
// bootstrap (dataLayer/gtag/clarity) is ordinary code in this effect, never
// script text. Preview and dev builds load no analytics at all.
export default function Analytics() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = siteConfig.analyticsTags as AnalyticsTags | undefined;
    if (!tags) return;

    const addScript = (src: string, attrs?: Record<string, string>) => {
      // Never append a tag the page already carries (hot reloads, remounts).
      if (document.head.querySelector(`script[src="${src}"]`)) return;
      const el = document.createElement("script");
      el.src = src;
      el.async = true;
      if (attrs) {
        for (const [name, value] of Object.entries(attrs)) {
          el.setAttribute(name, value);
        }
      }
      document.head.appendChild(el);
    };

    // Google Analytics 4
    if (tags.ga4) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function gtag() {
        // eslint-disable-next-line prefer-rest-params
        window.dataLayer?.push(arguments as unknown as unknown[]);
      };
      window.gtag("js", new Date());
      window.gtag("config", tags.ga4);
      addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
    }

    // Microsoft Clarity
    if (tags.clarity) {
      if (!window.clarity) {
        const clarity: ((...args: unknown[]) => void) & { q?: unknown[] } = (
          ...args: unknown[]
        ) => {
          clarity.q?.push(args);
        };
        clarity.q = [];
        window.clarity = clarity;
      }
      addScript(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
    }

    // Google Tag Manager
    if (tags.gtm) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      addScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`);
    }

    // Cloudflare Web Analytics
    if (tags.cloudflare) {
      addScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    // Plausible (src always read from the config, never written here)
    if (tags.plausible?.src) {
      addScript(tags.plausible.src, {
        "data-domain": tags.plausible.domain ?? window.location.hostname,
      });
    }
  }, []);

  return null;
}
