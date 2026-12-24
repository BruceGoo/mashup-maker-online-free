import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "../../lib/ui-strings";
import { renderCopy } from "../../lib/copy";
import type { NativeRouteProps } from "./registry";

// The mashup-copyright guide: a content page in the same family as
// /how-to-make-a-mashup-of-two-songs/ — same header, footer, hero, section
// and plan-card classes — with the copy agent's frozen words rendered as
// they are. No tool, sign-in, upload or price here: the page answers the
// legality question and hands the reader to the browser tool on the home
// page (the hero CTA and the copy's own links).
export default function MashupCopyrightPage({ route, content, config }: NativeRouteProps) {
  const s = uiStringsFor(config.language);
  const lastCheckedAt = (content as { lastCheckedAt?: string }).lastCheckedAt ?? "";
  const lastCheckedLabel = lastCheckedAt
    ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(
        new Date(lastCheckedAt),
      )
    : "";

  return (
    <>
      <a className="skip-link" href="#main">{s.skipToContent}</a>
      <SiteHeader route={route} config={config} />
      <main id="main">
        <section className="hero container">
          <h1 className="hero-title">{content.h1}</h1>
          {lastCheckedLabel ? (
            <p className="updated">
              Last updated <time dateTime={lastCheckedAt}>{lastCheckedLabel}</time>
            </p>
          ) : null}
          <p className="hero-lede">{renderCopy(content.heroText)}</p>
          {content.ctas?.length ? (
            <div className="hero-ctas">
              {content.ctas.map((c) => (
                <a key={c.href} className={c.primary ? "btn btn-primary" : "btn btn-secondary"} href={c.href}>
                  {c.label}
                </a>
              ))}
            </div>
          ) : null}
        </section>

        {content.sections.map((section) => (
          <section className="section container" id={section.id} key={section.id}>
            <h2 className="section-title">{section.title}</h2>
            {section.items?.length === 1 && section.body ? (
              /* One worked example sits beside the prose, so the section
                 keeps both halves filled; a set of cards keeps the full
                 width below the text. */
              <div className="two-col">
                <p className="section-body">{renderCopy(section.body)}</p>
                {section.items.map((item) => (
                  <div className="plan" key={item.title}>
                    <h3>{item.title}</h3>
                    <p>{renderCopy(item.body)}</p>
                  </div>
                ))}
              </div>
            ) : (
              <>
                {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
                {section.items?.length ? (
                  <div className="two-col">
                    {section.items.map((item) => (
                      <div className="plan" key={item.title}>
                        <h3>{item.title}</h3>
                        <p>{renderCopy(item.body)}</p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </>
            )}
          </section>
        ))}

        {content.faq?.length ? (
          <section className="section container" id="faq">
            <h2 className="section-title">Questions about mashup copyright</h2>
            <div className="faq">
              {content.faq.map((qa) => (
                <details key={qa.question}>
                  <summary>{qa.question}</summary>
                  <p>{renderCopy(qa.answer)}</p>
                </details>
              ))}
            </div>
          </section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
