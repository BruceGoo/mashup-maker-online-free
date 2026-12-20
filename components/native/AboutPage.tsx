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
                <div className="prose prose-center">{paragraphs(section)}</div>
                <figure className="mixgraph">
                  <svg viewBox="0 0 980 300" role="img" aria-label={s.mixGraphCaption}>
                    <title>{s.mixGraphCaption}</title>
                    {/* Song A: full band, straight into the level control */}
                    <path d="M 186 62 H 232" stroke="#f2b23c" strokeWidth="2.5" fill="none" />
                    <path d="M 386 62 C 480 62, 520 150, 642 150" stroke="#f2b23c" strokeWidth="2.5" fill="none" />
                    {/* Song B: resampled to A's tempo, bass cut, then level */}
                    <path d="M 186 244 H 232" stroke="#58c2ae" strokeWidth="2.5" fill="none" />
                    <path d="M 386 244 H 432" stroke="#58c2ae" strokeWidth="2.5" fill="none" />
                    <path d="M 586 244 C 620 244, 616 170, 642 170" stroke="#58c2ae" strokeWidth="2.5" fill="none" />
                    {/* Mix bus to the MP3 encoder */}
                    <path d="M 796 150 H 842" stroke="#7a948d" strokeWidth="2.5" fill="none" />
                    {[
                      { x: 16, y: 36, w: 170, label: "Song A · full band" },
                      { x: 232, y: 36, w: 154, label: "Level √balance" },
                      { x: 16, y: 218, w: 170, label: "Song B · vocal bias" },
                      { x: 232, y: 218, w: 154, label: "Tempo fit ×ratio" },
                      { x: 432, y: 218, w: 154, label: "Bass cut 150 Hz" },
                      { x: 642, y: 124, w: 154, label: "Equal-power mix" },
                      { x: 842, y: 124, w: 122, label: "MP3 export" },
                    ].map((box) => (
                      <g key={`${box.x}-${box.y}`}>
                        <rect x={box.x} y={box.y} width={box.w} height={52} rx="8" fill="#1a2e29" stroke="#7a948d" strokeWidth="1.5" />
                        <text x={box.x + box.w / 2} y={box.y + 31} textAnchor="middle" fontSize="13.5" fill="#f1ece2">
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
              <div className={section.id === "stem-separation" ? "prose prose-center" : "prose"}>
                {paragraphs(section)}
              </div>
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
