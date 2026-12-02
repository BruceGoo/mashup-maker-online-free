"use client";

import { usePathname } from "next/navigation";
import type { Route, SiteConfig } from "../../lib/site-config";
import { normalizeRoutePath } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import AuthButton from "./AuthButton";
import Analytics from "./Analytics";
import PageEvents from "./PageEvents";

// The site's shared chrome: a quiet dark bar (brand left, nav grouped next
// to it, sign-in at the far right when it is configured) and a footer that
// carries every top-level page. Both take their words and links from
// lib/site-config.json; the platform paints nothing itself.

export function SiteHeader({
  route,
  config,
  currentPath,
}: {
  route: Route;
  config: SiteConfig;
  currentPath?: string;
}) {
  const pathname = usePathname();
  const s = uiStringsFor(config.language);
  // aria-current follows the real URL: usePathname by default, with
  // currentPath as an explicit override and route.path as the prerender
  // fallback.
  const here = normalizeRoutePath(pathname ?? currentPath ?? route.path);
  return (
    <>
      <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
      {/* measurement: the owner's analytics tags and page_view, on every page */}
      <Analytics />
      <PageEvents />
      <header className="site-header">
      <div className="container site-header-bar">
        <a className="brand" href="/">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {config.brandLogo ? (
            <img className="brand-mark" src={config.brandLogo} alt="" width={28} height={28} />
          ) : null}
          <span className="brand-name">{config.brandName}</span>
        </a>
        <nav className="site-nav" aria-label={s.navLabel}>
          {config.nav.map((item) => {
            const active = normalizeRoutePath(item.href) === here;
            return (
              <a key={item.href} href={item.href} aria-current={active ? "page" : undefined}>
                {item.label}
              </a>
            );
          })}
        </nav>
        <AuthButton />
      </div>
    </header>
    </>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-about">
            <p className="footer-brand">{config.brandName}</p>
            <p>{config.footerNote}</p>
          </div>
          {(config.footerGroups ?? []).map((group) => (
            <nav className="footer-group" key={group.title} aria-label={group.title}>
              <h2 className="footer-group-title">{group.title}</h2>
              <ul className="footer-links">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <a href={link.href}>{link.label}</a>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <p className="footer-small">
          © {new Date().getFullYear()} {config.brandName}. Not affiliated with any record label,
          artist or music platform. <a href="https://shipsite.ai">Made with ShipSite.ai</a>
        </p>
      </div>
    </footer>
  );
}
