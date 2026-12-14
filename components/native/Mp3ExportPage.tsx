import MashupMaker from "./MashupMaker";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "../../lib/ui-strings";
import { renderCopy } from "../../lib/copy";
import type { NativeRouteProps } from "./registry";

// The MP3-export guide: the same free engine as the home, embedded as the
// page's own working tool, with the copy agent's frozen words rendered as
// they are below it. A searcher lands here asking how to get an MP3 out of
// a mashup for free; the answer sits at the top (try it right here) and the
// detail — formats, quality, limits — follows in the page's sections. The
// page ends by handing the reader back up to the tool on this page.
export default function Mp3ExportPage({ route, content, config }: NativeRouteProps) {
  const s = uiStringsFor(config.language);
  const primaryCta = content.ctas?.[0];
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
        <div className="top-flow">
          <section className="hero container">
            <h1 className="hero-title">{content.h1}</h1>
            {lastCheckedLabel ? (
              <p className="updated">
                Last updated <time dateTime={lastCheckedAt}>{lastCheckedLabel}</time>
              </p>
            ) : null}
          </section>
          <section className="container tool-section" id="tool">
            <MashupMaker s={s} />
          </section>
          <div className="container lede-item">
            <p className="hero-lede">{renderCopy(content.heroText)}</p>
          </div>
        </div>

        {primaryCta ? (
          <div className="container tool-after">
            <p>
              <a className="quiet-link" href={primaryCta.href}>
                {primaryCta.label}
              </a>
            </p>
          </div>
        ) : null}

        <section className="container section" id="guide-link">
          <p className="section-body">
            New to mashups? <a href="/how-to-make-a-mashup-of-two-songs/">How to make a mashup of two songs</a>{" "}
            walks through the whole process step by step — matching tempo and key, blending the two songs and exporting.
          </p>
        </section>

        {content.sections.map((section) => {
          if (section.id === "what-free-includes" || section.id === "limits") {
            return (
              <section className="container section" id={section.id} key={section.id}>
                <h2 className="section-title">{section.title}</h2>
                {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
                <div className="two-col">
                  {section.items?.map((item) => (
                    <div className="plan" key={item.title}>
                      <h3>{item.title}</h3>
                      <p>{renderCopy(item.body)}</p>
                    </div>
                  ))}
                </div>
              </section>
            );
          }
          return (
            <section className="container section" id={section.id} key={section.id}>
              <h2 className="section-title">{section.title}</h2>
              {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
            </section>
          );
        })}

        {content.faq?.length ? (
          <section className="container section" id="faq">
            <h2 className="section-title">Questions about exporting MP3s</h2>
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
          <a className="quiet-link" href="/how-to-make-a-mashup-of-two-songs/">New to mashups? Follow the step-by-step guide to making a mashup of two songs</a>
        </p>
        <p className="closing container">
          <a className="quiet-link" href="/pricing/">Compare the free tool with Pro on the pricing page</a>
        </p>
        <p className="closing container">
          <a className="quiet-link" href="/songs-to-mashup-together/">Looking for what to mix? Browse the song pairings that mash well together</a>
        </p>
        <div className="closing-section container">
          <p className="closing-line">
            The mixer on this page is the same free tool this guide describes — your two songs never leave your browser.
          </p>
          <p>
            <a className="closing-link" href="#tool">Add both songs to start</a>
          </p>
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
