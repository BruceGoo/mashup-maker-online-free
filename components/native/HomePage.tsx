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

  return (
    <>
      <a className="skip-link" href="#main">{s.skipToContent}</a>
      <SiteHeader route={route} config={config} />
      <main id="main">
        <div className="top-flow">
          <section className="hero container">
            <h1 className="hero-title">{content.h1}</h1>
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
                <div className="two-col-even">
                  {section.items?.map((item) => (
                    <div className="plan" key={item.title}>
                      <h3>{item.title}</h3>
                      <p>{renderCopy(item.body)}</p>
                    </div>
                  ))}
                </div>
                {/* The reading stretch from "Going deeper" needs a landing
                    point: the section's own facts, in one table drawn in code. */}
                <figure className="mixgraph">
                  <table className="formats-table">
                    <tbody>
                      <tr>
                        <th scope="row">What you load</th>
                        <td>Your own audio files — songs up to 6 minutes each on the free path.</td>
                      </tr>
                      <tr>
                        <th scope="row">What you get</th>
                        <td>An MP3 download of the mix, free, straight from your browser.</td>
                      </tr>
                      <tr>
                        <th scope="row">Where the work runs</th>
                        <td>The mix runs in your browser; Pro&rsquo;s cloud stem separation is the paid extra.</td>
                      </tr>
                    </tbody>
                  </table>
                  <figcaption>{s.formatsTableCaption}</figcaption>
                </figure>
              </section>
            );
          }
          if (section.id === "no-install" || section.id === "free-path" || section.id === "files-local") {
            return (
              <section className="container section" id={section.id} key={section.id}>
                <div className="two-col">
                  <div>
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
                  </div>
                  {section.id === "no-install" ? (
                    /* Desktop software vs this tool, side by side, so the
                       scanning visitor has something to land on. */
                    <figure className="mixgraph">
                      <table className="formats-table">
                        <tbody>
                          <tr>
                            <th scope="row">Getting started</th>
                            <td>Desktop app: download an installer, wait for it, find it again later. Here: open the page and load two songs.</td>
                          </tr>
                          <tr>
                            <th scope="row">Before the first mix</th>
                            <td>Desktop app: an account or a licence key. Here: nothing — no sign-up, no registration.</td>
                          </tr>
                          <tr>
                            <th scope="row">On your machine</th>
                            <td>Desktop app: gigabytes of software that updates itself. Here: nothing installed, nothing to update.</td>
                          </tr>
                        </tbody>
                      </table>
                      <figcaption>{s.compareCaption}</figcaption>
                    </figure>
                  ) : section.id === "free-path" ? (
                    /* The free path in numbers, in one table drawn in code. */
                    <figure className="mixgraph">
                      <table className="formats-table">
                        <tbody>
                          <tr>
                            <th scope="row">Included free</th>
                            <td>Beat-matching, key detection, waveform preview, MP3 export.</td>
                          </tr>
                          <tr>
                            <th scope="row">Sign-up needed</th>
                            <td>None — no account, no email address.</td>
                          </tr>
                          <tr>
                            <th scope="row">Song length</th>
                            <td>Up to 6 minutes per song.</td>
                          </tr>
                          <tr>
                            <th scope="row">Where it runs</th>
                            <td>In your browser, on your device.</td>
                          </tr>
                        </tbody>
                      </table>
                      <figcaption>{s.freePathCaption}</figcaption>
                    </figure>
                  ) : (
                    /* The local-only route, drawn in code: device to browser to
                       downloads, with the server shown as never reached. */
                    <figure className="mixgraph">
                      <svg viewBox="0 0 960 170" role="img" aria-label={s.filesLocalAlt}>
                        {[
                          { x: 10, label: "Your files" },
                          { x: 385, label: "Your browser" },
                          { x: 760, label: "Your downloads" },
                        ].map(({ x, label }) => (
                          <g key={x}>
                            <rect
                              x={x}
                              y={30}
                              width={190}
                              height={60}
                              rx={12}
                              fill="rgba(241, 236, 226, 0.05)"
                              stroke="rgba(125, 154, 144, 0.45)"
                            />
                            <text x={x + 95} y={65} textAnchor="middle" fontSize={15} fill="currentColor">
                              {label}
                            </text>
                          </g>
                        ))}
                        {[200, 575].map((x) => (
                          <g key={x} stroke="#7d9a90" strokeWidth={1.5} fill="#7d9a90">
                            <line x1={x} y1={60} x2={x + 40} y2={60} />
                            <polygon points={`${x + 48},60 ${x + 38},55 ${x + 38},65`} stroke="none" />
                          </g>
                        ))}
                        <rect x={385} y={120} width={190} height={40} rx={12} fill="none" stroke="#7d9a90" strokeDasharray="6 5" />
                        <text x={480} y={145} textAnchor="middle" fontSize={14} fill="currentColor">
                          Any server — never reached
                        </text>
                      </svg>
                      <figcaption>{s.filesLocalCaption}</figcaption>
                    </figure>
                  )}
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
              {section.id === "guide" ? (
                /* The reading stretch needs something to land on: the tool's
                   own route, drawn in code from the how-it-works facts. */
                <figure className="mixgraph">
                  <svg viewBox="0 0 960 120" role="img" aria-label={s.mixFlowAlt}>
                    {[
                      { x: 10, label: "Load two songs" },
                      { x: 260, label: "Tempo & key detected" },
                      { x: 510, label: "Blend, balance, preview" },
                      { x: 760, label: "Save the MP3" },
                    ].map(({ x, label }) => (
                      <g key={x}>
                        <rect
                          x={x}
                          y={30}
                          width={190}
                          height={60}
                          rx={12}
                          fill="rgba(241, 236, 226, 0.05)"
                          stroke="rgba(125, 154, 144, 0.45)"
                        />
                        <text x={x + 95} y={65} textAnchor="middle" fontSize={15} fill="currentColor">
                          {label}
                        </text>
                      </g>
                    ))}
                    {[200, 450, 700].map((x) => (
                      <g key={x} stroke="#7d9a90" strokeWidth={1.5} fill="#7d9a90">
                        <line x1={x} y1={60} x2={x + 40} y2={60} />
                        <polygon points={`${x + 48},60 ${x + 38},55 ${x + 38},65`} stroke="none" />
                      </g>
                    ))}
                  </svg>
                  <figcaption>{s.mixFlowCaption}</figcaption>
                </figure>
              ) : null}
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
