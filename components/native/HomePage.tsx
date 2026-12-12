import MashupMaker from "./MashupMaker";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "../../lib/ui-strings";
import { renderCopy } from "../../lib/copy";
import type { NativeRouteProps } from "./registry";

// The home, from its approved drawing: the headline and one lede, then the
// tool as the first screen's subject. Below it the sections follow the
// visitor's questions — how it works, formats and limits, the night-floor
// photograph as proof, then the questions — and the last line returns to
// the tool. On a phone the lede steps below the tool so the first action
// sits in the upper half of the first screen.
export default function HomePage({ route, content, config }: NativeRouteProps) {
  const s = uiStringsFor(config.language);
  const primaryCta = content.ctas?.[0];
  const secondaryCta = content.ctas?.[1];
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
          {/* The lede sits under the tool: the first screen carries the
              headline and the tool only, and the explanation follows. On a
              phone the order rules in frame/global CSS keep this order. */}
          <div className="container lede-item">
            <p className="hero-lede">{renderCopy(content.heroText)}</p>
          </div>
        </div>

        {secondaryCta ? (
          <div className="container tool-after">
            <p>
              <a className="quiet-link" href={secondaryCta.href}>
                {secondaryCta.label}
              </a>
            </p>
          </div>
        ) : null}

        {content.sections.map((section, index) => {
          if (section.id === "how-it-works") {
            return (
              <section className="container section" id={section.id} key={section.id}>
                <div className="two-col">
                  <div>
                    <h2 className="section-title">{section.title}</h2>
                    {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
                    <ol className="steps">
                      {section.steps?.map((step) => (
                        <li key={step.title}>
                          <div className="step-body">
                            <strong>{step.title}</strong>
                            <p>{renderCopy(step.body)}</p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>
                  <figure className="booth-figure">
                    <img src="/images/booth-hands.png" alt={s.boothAlt} loading="lazy" width={880} height={660} />
                    <figcaption>{s.boothCaption}</figcaption>
                  </figure>
                </div>
              </section>
            );
          }
          if (section.id === "formats") {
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
          if (section.id === "night-floor") {
            return (
              <figure className="band" key={section.id}>
                <img src="/images/night-floor.png" alt={s.floorAlt} loading="lazy" width={1600} height={600} />
                <figcaption>{s.floorCaption}</figcaption>
              </figure>
            );
          }
          if (section.id === "faq") {
            return (
              <section className="container section" id={section.id} key={section.id}>
                <h2 className="section-title">{section.title}</h2>
                <div className="faq-list">
                  {content.faq?.map((qa) => (
                    <details className="faq" key={qa.question}>
                      <summary>{qa.question}</summary>
                      <p>{renderCopy(qa.answer)}</p>
                    </details>
                  ))}
                </div>
              </section>
            );
          }
          return (
            <section className="container section" id={section.id} key={section.id}>
              <h2 className="section-title">{section.title}</h2>
              {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
              {section.items ? (
                <ul className="cards">
                  {section.items.map((item) => (
                    <li key={item.title}>
                      <strong>{item.title}</strong>
                      <p>{renderCopy(item.body)}</p>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          );
        })}

        <section className="container section section-half closing-section">
          {primaryCta ? (
            <p className="closing">
              <a className="closing-link" href="#tool">{primaryCta.label}</a>
            </p>
          ) : null}
        </section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
