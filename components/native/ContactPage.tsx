import ContactForm from "../site/ContactForm";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "../../lib/ui-strings";
import { renderCopy } from "../../lib/copy";
import type { NativeRouteProps } from "./registry";

// The contact page: the form leads as one centered column where the eye
// lands, and the guidance for what to send reads as two peer columns
// under it — no grid track sits half empty. The form posts to this
// site's own Worker and reports the result in its own status line.
export default function ContactPage({ route, content, config }: NativeRouteProps) {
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

        <section className="section container" id="contact-form">
          <div className="contact-card">
            <h2 className="section-title">{content.sections.find((sec) => sec.id === "contact-form")?.title}</h2>
            <ContactForm />
          </div>
        </section>

        <section className="section container" id="contact-guidance">
          <div className="two-col-even">
            {content.sections
              .filter((sec) => sec.id !== "contact-form")
              .map((section) => (
                <div className="contact-side" id={section.id} key={section.id}>
                  <h2 className="section-title">{section.title}</h2>
                  {section.body ? (
                    <div className="prose">
                      {section.body.split(/\n\n+/).map((paragraph, pIndex) => (
                        <p key={pIndex}>{renderCopy(paragraph)}</p>
                      ))}
                    </div>
                  ) : null}
                  {section.items?.length ? (
                    <ul className="side-list">
                      {section.items.map((item) => (
                        <li key={item.title}>
                          <strong>{item.title}</strong> — {renderCopy(item.body)}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ))}
          </div>
        </section>

        {primaryCta ? (
          <p className="closing container">
            <a className="closing-link" href={primaryCta.href}>
              {primaryCta.label}
            </a>
          </p>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
