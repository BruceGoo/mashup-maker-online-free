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

        {content.sections.map((section) => {
          if (section.id === "export-specs" || section.id === "steps-mix-here-export-save") {
            return (
              <section className="container section" id={section.id} key={section.id}>
                <h2 className="section-title">{section.title}</h2>
                <div className="two-col">
                  {section.body ? <p className="section-body">{renderCopy(section.body)}</p> : null}
                  {section.id === "export-specs" ? (
                    /* The free download in one table drawn in code, so the
                       section's facts are scannable, not a prose wall. */
                    <figure className="mixgraph">
                      <table className="formats-table">
                        <tbody>
                          <tr>
                            <th scope="row">File written</th>
                            <td>MP3 at one fixed quality — no bitrate setting to pick.</td>
                          </tr>
                          <tr>
                            <th scope="row">What it carries</th>
                            <td>The whole blend you auditioned: balance, offset, full length.</td>
                          </tr>
                          <tr>
                            <th scope="row">Song length</th>
                            <td>Up to 6 minutes per track (12 on Pro).</td>
                          </tr>
                          <tr>
                            <th scope="row">Cost and account</th>
                            <td>Free — no card, no sign-in at any point in the flow.</td>
                          </tr>
                          <tr>
                            <th scope="row">Where it is written</th>
                            <td>Inside this browser tab; neither track is uploaded.</td>
                          </tr>
                          <tr>
                            <th scope="row">Where it lands</th>
                            <td>Your browser&rsquo;s download folder, as an ordinary audio file.</td>
                          </tr>
                        </tbody>
                      </table>
                      <figcaption>Every row describes the file the mixer on this page writes.</figcaption>
                    </figure>
                  ) : (
                    /* The three moves drawn in code, so the wait and the order
                       read at a glance beside the prose. */
                    <figure className="mixgraph">
                      <svg viewBox="0 0 960 130" role="img" aria-label="Three moves: load both songs, set the blend, press export">
                        <g fill="none" strokeWidth="2">
                          <rect x="20" y="30" width="240" height="70" rx="10" stroke="var(--line, #555)" />
                          <rect x="360" y="30" width="240" height="70" rx="10" stroke="var(--line, #555)" />
                          <rect x="700" y="30" width="240" height="70" rx="10" stroke="var(--accent, #58c2ae)" />
                          <path d="M260 65 H352" stroke="var(--line, #555)" />
                          <path d="M600 65 H692" stroke="var(--line, #555)" />
                        </g>
                        <g fill="var(--text, #eee)" fontSize="22" textAnchor="middle">
                          <text x="140" y="60">1 · Load songs</text>
                          <text x="140" y="88" fontSize="17" fill="var(--text-muted, #999)">file pickers above</text>
                          <text x="480" y="60">2 · Set the blend</text>
                          <text x="480" y="88" fontSize="17" fill="var(--text-muted, #999)">balance and offset sliders</text>
                          <text x="820" y="60" fill="var(--accent, #58c2ae)">3 · Press export</text>
                          <text x="820" y="88" fontSize="17" fill="var(--text-muted, #999)">MP3 in seconds</text>
                        </g>
                      </svg>
                      <figcaption>The whole job, in the order the mixer runs it.</figcaption>
                    </figure>
                  )}
                </div>
              </section>
            );
          }
          if (section.items?.length) {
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
          <a className="quiet-link" href="/">Ready to mix rather than read? Open the mashup maker home and load two songs</a>
        </p>
        <p className="closing container">
          <a className="quiet-link" href="/how-to-make-a-mashup-of-two-songs/">New to mashups? Follow the step-by-step guide to making a mashup of two songs</a>
        </p>
        <p className="closing container">
          <a className="quiet-link" href="/pricing/">Compare the free tool with Pro on the pricing page</a>
        </p>
        <p className="closing container">
          <a className="quiet-link" href="/songs-to-mashup-together/">Looking for what to mix? Browse the song pairings that mash well together</a>
        </p>
        <p className="closing container">
          <a className="quiet-link" href="/mashup-copyright/">Before you upload your mix, read what copyright means for mashups</a>
        </p>

        <div className="closing-section container">
          <p className="closing-line">
            The mixer on this page is the same free tool this guide describes — settle your blend in it, and the finished MP3 saves without leaving the page.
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
