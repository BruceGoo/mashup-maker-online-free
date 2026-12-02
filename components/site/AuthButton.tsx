"use client";

import { useEffect, useState } from "react";
import { uiStringsFor } from "../../lib/ui-strings";

// The header's sign-in control. The site's own Worker decides at
// /api/auth/config whether Google sign-in is configured for this
// deployment; the control only appears when it is, so a visitor never
// meets a dead button. When the owner adds their Google client, this
// turns itself on with no code change.
export default function AuthButton() {
  const [ready, setReady] = useState(false);
  const s = uiStringsFor("en");

  useEffect(() => {
    let alive = true;
    fetch("/api/auth/config")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { sign_in_ready?: boolean } | null) => {
        if (alive && data && data.sign_in_ready === true) setReady(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (!ready) return null;
  return (
    <a className="btn btn-ghost auth-link" href="/api/auth/google/start" data-shipsite-google-login>
      {s.signIn}
    </a>
  );
}
