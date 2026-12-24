import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "../../lib/ui-strings";
import { renderCopy } from "../../lib/copy";
import type { NativeRouteProps } from "./registry";

// The step-by-step guide page: a content page in the same family as
// /pricing/ — same header, footer, hero, section and plan-card classes —
// with the copy agent's frozen words rendered as they are. No tool here:
// the page walks the reader through the process and hands them to the tool
// on the home page (primary CTA and the copy's own links), and to the MP3
// export page for the export details.
// Jump targets some inbound links and documents expect, mapped onto the
// frozen sections that carry them: each alias is a height-0 marker on the
// matching section, so the URL fragments resolve without renaming ids.
const SECTION_ANCHOR_ALIASES: Record<string, string[]> = {
  "step-5-listen-back": ["step-5-preview-and-export"],
  "make-your-own-now": ["try-it"],
  "self-check": ["common-mistakes"],
};

export default function HowToMashupPage({ route, content, config }: NativeRouteProps) {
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
            {(SECTION_ANCHOR_ALIASES[section.id] ?? []).map((alias) => (
              <span key={alias} id={alias} className="anchor-alias" aria-hidden="true" />
            ))}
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
            <h2 className="section-title">Questions about making a mashup</h2>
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

        <p className="closing container">
          <a className="quiet-link" href="/mashup-maker-online-free-mp3/">See the free MP3 export guide for formats and quality</a>
        </p>
        <p className="closing container">
          <a className="quiet-link" href="/songs-to-mashup-together/">Need song ideas? Browse the song pairings that mash well together</a>
        </p>
        <p className="closing container">
          <a className="quiet-link" href="/mashup-copyright/">Before you share your mix, read what copyright means for mashups</a>
        </p>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
