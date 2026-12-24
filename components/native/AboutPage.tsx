import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "../../lib/ui-strings";
import { renderCopy } from "../../lib/copy";
import type { NativeRouteProps } from "./registry";

// The about page: who runs the site, how a mashup is made here, and the
// honest limits — one reading column, a wide band photograph under the free
// includes, the mix graph drawn from the mixer's real wiring, ending at the tool.
export default function AboutPage({ route, content, config }: NativeRouteProps) {
  const s = uiStringsFor(config.language);
  const primaryCta = content.ctas?.[0];

  const paragraphs = (section: { body?: string }) =>
    section.body ? section.body.split(/\n\n+/).map((paragraph, i) => <p key={i}>{renderCopy(paragraph)}</p>) : null;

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
          {primaryCta ? (
            <div className="hero-ctas">
              <a className="btn btn-primary" href={primaryCta.href}>
                {primaryCta.label}
              </a>
            </div>
          ) : null}
        </section>

        {content.sections.map((section, index) => {
          if (section.id === "who-it-is-for") {
            return (
              <section className="section container" id={section.id} key={section.id}>
                <h2 className="section-title">{section.title}</h2>
                <div className="prose">{paragraphs(section)}</div>
              </section>
            );
          }
          if (section.id === "how-a-mix-is-made") {
            return (
              <section className="section container" id={section.id} key={section.id}>
                <h2 className="section-title">{section.title}</h2>
                {/* The prose is short and the flow graph tall: let the text
                    span the full measure and the graph follow it, so no grid
                    track sits half empty. */}
                <div className="prose">{paragraphs(section)}</div>
                <figure className="mixgraph">
                    <svg viewBox="0 0 324 430" role="img" aria-label={s.mixGraphCaption}>
                      <title>{s.mixGraphCaption}</title>
                      {/* Song A: full band, straight into the level control */}
                      <path d="M160 52 V64" stroke="#f2b23c" strokeWidth="2.5" fill="none" />
                      <path d="M160 108 V124 H310 V342 H300" stroke="#f2b23c" strokeWidth="2.5" fill="none" />
                      {/* Song B: resampled to A's tempo, bass cut, then level */}
                      <path d="M160 176 V188" stroke="#58c2ae" strokeWidth="2.5" fill="none" />
                      <path d="M160 232 V244" stroke="#58c2ae" strokeWidth="2.5" fill="none" />
                      <path d="M160 288 V320" stroke="#58c2ae" strokeWidth="2.5" fill="none" />
                      {/* Mix bus to the MP3 encoder */}
                      <path d="M160 364 V376" stroke="#7a948d" strokeWidth="2.5" fill="none" />
                      {[
                        { y: 8, label: "Song A · full band" },
                        { y: 64, label: "Level √balance" },
                        { y: 132, label: "Song B · vocal bias" },
                        { y: 188, label: "Tempo fit ×ratio" },
                        { y: 244, label: "Bass cut 150 Hz" },
                        { y: 320, label: "Equal-power mix" },
                        { y: 376, label: "MP3 export" },
                      ].map((box) => (
                        <g key={box.y}>
                          <rect x="20" y={box.y} width="280" height="44" rx="8" fill="#1a2e29" stroke="#7a948d" strokeWidth="1.5" />
                          <text x="160" y={box.y + 27} textAnchor="middle" fontSize="12.5" fill="#f1ece2">
                            {box.label}
                          </text>
                        </g>
                      ))}
                    </svg>
                    <figcaption>{s.mixGraphCaption}</figcaption>
                  </figure>
              </section>
            );
          }
          return (
            <section className="section container" id={section.id} key={section.id}>
              <h2 className="section-title">{section.title}</h2>
              {section.id === "stem-separation" ? (
                <div className="two-col">
                  <div className="prose">{paragraphs(section)}</div>
                  <aside className="key-facts">
                    <div className="key-fact">
                      <strong>$9</strong>
                      <span>Pro, per month</span>
                    </div>
                    <div className="key-fact">
                      <strong>60</strong>
                      <span>separations a month</span>
                    </div>
                    <div className="key-fact">
                      <strong>0</strong>
                      <span>files uploaded in the free mix</span>
                    </div>
                  </aside>
                </div>
              ) : (
                <div className="prose">{paragraphs(section)}</div>
              )}
              {section.items?.length ? (
                <ul className="cards-2">
                  {section.items.map((item) => (
                    <li key={item.title} className="card">
                      <strong>{item.title}</strong>
                      <p>{renderCopy(item.body)}</p>
                    </li>
                  ))}
                </ul>
              ) : null}
              {section.id === "what-free-includes" ? (
                <figure className="band">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/images/bedroom-session.png" alt={s.bedroomAlt} loading="lazy" width={1880} height={1253} />
                  <figcaption>{s.bedroomCaption}</figcaption>
                </figure>
              ) : null}
              {index === content.sections.length - 1 && primaryCta ? (
                <p className="closing">
                  <a className="closing-link" href={primaryCta.href}>
                    {primaryCta.label}
                  </a>
                </p>
              ) : null}
            </section>
          );
        })}

        {content.faq?.length ? (
          <section className="section container" id="faq">
            <h2 className="section-title">Common questions</h2>
            <div className="faq-list">
              {content.faq.map((qa) => (
                <details className="faq" key={qa.question}>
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
