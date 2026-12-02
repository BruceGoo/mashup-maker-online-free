"use client";

import { siteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";

// The sign-in slot at the far right of the header. The site launches
// free-first: while google_sign_in sits in freeFirstLaunch.deferred the
// Worker's /api/auth/signin answers "google_auth_not_configured", so
// nothing renders here and the free path carries no account chrome. When
// sign-in is turned on (dropped from the deferred list), this becomes the
// quiet sign-in link the chrome was designed around.
export default function AuthButton() {
  const deferred = siteConfig.freeFirstLaunch?.deferred ?? [];
  if (deferred.includes("google_sign_in")) return null;
  const s = uiStringsFor(siteConfig.language);
  return (
    <a className="btn btn-secondary auth-button" href="/api/auth/signin">
      {s.signIn}
    </a>
  );
}
