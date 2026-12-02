import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "../../lib/ui-strings";
import { renderCopy } from "../../lib/copy";
import type { NativeRouteProps } from "./registry";

// The three legal pages (privacy, terms, copyright) are drawn the same
// way: a heading with its lede, then each policy section as prose in one
// reading column, ending with the approved way back.
export function LegalPage({ route, content, config }: NativeRouteProps) {
  const s = uiStringsFor(config.language);
  const primaryCta = content.ctas?.[0];

  return (
    <>
      <a className="skip-link" href="#main">
        {s.skipToContent}
      </a>
      <SiteHeader route={route} config={config} />
      <main id="main">
        <section className="hero container">
          <h1 className="hero-title">{content.h1}</h1>
          <p className="hero-lede">{renderCopy(content.heroText)}</p>
        </section>

        <div className="container legal-body">
          {content.sections.map((section) => (
            <section className="section" id={section.id} key={section.id}>
              <h2>{section.title}</h2>
              {section.body ? (
                section.body.split(/\n\n+/).map((paragraph, pIndex) => (
                  <p key={pIndex}>{renderCopy(paragraph)}</p>
                ))
              ) : null}
              {section.items?.length ? (
                <ul>
                  {section.items.map((item) => (
                    <li key={item.title}>
                      <strong>{item.title}</strong> — {renderCopy(item.body)}
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
          {primaryCta ? (
            <p className="closing">
              <a className="closing-link" href={primaryCta.href}>
                {primaryCta.label}
              </a>
            </p>
          ) : null}
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
