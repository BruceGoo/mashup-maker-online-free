"use client";

import { useEffect, useState } from "react";
import { trackOnce } from "../../lib/telemetry";

// The trust note beside the plans, rendered where the visitor sees the paid
// tiers. Two jobs: mark the paywall/upgrade prompt on the funnel (once per
// session) and show the real, count-only results of the last 7 days — never a
// fabricated number; while the fetch fails or has not landed, nothing shows.
export default function PlanTrust() {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    trackOnce("paywall_shown");
    let alive = true;
    fetch("/api/_site/stats")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { mashups7d?: unknown } | null) => {
        if (alive && data && typeof data.mashups7d === "number") setCount(data.mashups7d);
      })
      .catch(() => {
        // trust note stays quiet when the count cannot be read
      });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="plan-trust">
      <p className="plan-soon">
        The free plan costs nothing — no card, no account — so there is nothing to cancel or refund.
        Paid plans are not on sale yet; when they launch you will be able to cancel any time, and the
        exact refund terms will be shown on this page before you can pay.
      </p>
      {count !== null ? (
        <p className="table-note">
          {count === 1 ? "1 mashup" : `${count} mashups`} completed in the free browser tool in the
          last 7 days — every one mixed, exported and downloaded on the visitor&apos;s own device.
        </p>
      ) : null}
    </div>
  );
}
