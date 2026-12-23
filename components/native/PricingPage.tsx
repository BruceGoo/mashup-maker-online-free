import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "../../lib/ui-strings";
import { renderCopy } from "../../lib/copy";
import type { NativeRouteProps } from "./registry";
import PlanTrust from "./PlanTrust";
import PlanCta from "./PlanCta";

// The pricing page's role: the buyer scans three plans side by side, checks
// what each includes against the comparison table, and reaches the tool's
// own verb at the end. The big figure on each card is what the buyer pays
// today — the monthly price, or the yearly plan's monthly equivalent with
// "billed $90 yearly" beside it.

type TableShape = {
  caption?: string;
  columns: string[];
  rows: { cells: string[] }[];
  lastCheckedAt?: string;
};

type CtaExtra = { soon?: boolean };

const PRICE_RE = /^(\$[\d.]+)\s*(a month|a year|\/month|\/mo)?[.,]?\s*/;

function splitTitle(title: string): { name: string; tag: string } {
  const idx = title.indexOf("—");
  if (idx === -1) return { name: title, tag: "" };
  return { name: title.slice(0, idx).trim(), tag: title.slice(idx + 1).trim() };
}

function splitPrice(body: string): { figure: string; unit: string; rest: string } {
  const m = PRICE_RE.exec(body);
  if (!m) return { figure: "", unit: "", rest: body };
  const unit = (m[2] ?? "").replace("/", "").trim();
  const rest = body.slice(m[0].length).replace(/^,?\s*/, "");
  return { figure: m[1], unit, rest };
}

export default function PricingPage({ route, content, config }: NativeRouteProps) {
  const s = uiStringsFor(config.language);
  const recorded = (content.sections.find((sec) => sec.id === "comparison")?.table as unknown as TableShape | undefined)?.lastCheckedAt ?? "";
  const dateText = recorded
    ? new Date(recorded).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    : "";

  return (
    <>
      <a className="skip-link" href="#main">{s.skipToContent}</a>
      <SiteHeader route={route} config={config} />
      <main id="main">
        <section className="hero container">
          <h1 className="hero-title">{content.h1}</h1>
          <p className="hero-lede">{renderCopy(content.heroText)}</p>
          <div className="hero-ctas">
            {content.ctas
              .filter((c) => !(c as CtaExtra).soon)
              .map((c) => (
                <a key={c.href} className={c.primary ? "btn btn-primary" : "btn btn-secondary"} href={c.href}>
                  {c.label}
                </a>
              ))}
          </div>
        </section>

        {content.sections.map((section) => {
          if (section.id === "plans") {
            return (
              <section className="section container" key={section.id} id={section.id}>
                <h2 className="section-title">{section.title}</h2>
                {section.body ? (
                  <div className="prose">
                    <p>{renderCopy(section.body)}</p>
                  </div>
                ) : null}
                <div className="plans">
                  {(section.items ?? []).map((item, i) => {
                    const cta = content.ctas[i];
                    const ctaExtra = cta as unknown as CtaExtra | undefined;
                    const { name } = splitTitle(item.title);
                    const { figure, unit, rest } = splitPrice(item.body);
                    const soon = ctaExtra?.soon === true;
                    // The plan name is not an eyebrow above the price; it
                    // opens the card's supporting sentence instead, so the
                    // figure stays the headline the buyer scans first.
                    const restText = rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : rest;
                    const fine = figure ? `${name}. ${restText}` : item.body;
                    return (
                      <article className={i === 2 ? "plan plan-featured" : "plan"} key={item.title}>
                        <p className="plan-price">
                          {figure ? <span className="plan-figure">{figure}</span> : null}
                          {unit ? <span className="plan-unit"> {unit}</span> : null}
                        </p>
                        <p className="plan-fine">{fine}</p>
                        {cta ? (
                          soon ? (
                            // Free first by default: the built page ships the
                            // approved quiet "Coming soon" note only. While
                            // site-config carries freeFirstLaunch the page
                            // carries no checkout control; the Worker's
                            // checkout and webhook routes stay wired behind
                            // it for the platform's later switch-on.
                            <PlanCta />
                          ) : (
                            <a
                              className={cta.primary ? "btn btn-primary" : "btn btn-secondary"}
                              href={cta.href ?? "#plans"}
                            >
                              {cta.label}
                            </a>
                          )
                        ) : null}
                      </article>
                    );
                  })}
                </div>
                <PlanTrust />
              </section>
            );
          }
          if (section.id === "comparison") {
            const table = section.table as unknown as TableShape | undefined;
            if (!table) return null;
            return (
              <section className="section container" key={section.id} id={section.id}>
                <h2 className="section-title">{section.title}</h2>
                {section.body ? (
                  <div className="prose">
                    <p>{renderCopy(section.body)}</p>
                  </div>
                ) : null}
                <div className="table-wrap">
                  <table className="table">
                    {table.caption ? <caption>{table.caption}</caption> : null}
                    <thead>
                      <tr>
                        <th scope="col">
                          <span className="visually-hidden">What you get</span>
                        </th>
                        {table.columns.map((col) => (
                          <th scope="col" key={col}>
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {table.rows.map((row) => (
                        <tr key={row.cells[0]}>
                          <th scope="row">{row.cells[0]}</th>
                          {row.cells.slice(1).map((cell, ci) => (
                            <td key={ci}>{cell}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {recorded && dateText ? (
                  <p className="table-note">
                    {s.pricesRecorded}
                    <time dateTime={recorded}>{dateText}</time>.
                  </p>
                ) : null}
              </section>
            );
          }
          if (section.id === "faq") {
            return (
              <section className="section container" key={section.id} id={section.id}>
                <h2 className="section-title">{section.title}</h2>
                {section.body ? (
                  <div className="prose">
                    <p>{renderCopy(section.body)}</p>
                  </div>
                ) : null}
                <div className="faq">
                  {(content.faq ?? []).map((qa) => (
                    <details key={qa.question}>
                      <summary>{qa.question}</summary>
                      <p>{renderCopy(qa.answer)}</p>
                    </details>
                  ))}
                </div>
              </section>
            );
          }
          return null;
        })}

        <p className="closing container">
          <a className="closing-link" href="/">{content.ctas[0]?.label}</a>
        </p>
        <p className="closing container">
          <a className="quiet-link" href="/mashup-maker-online-free-mp3/">
            How to export your mashup as an MP3 online, free — formats, quality and limits
          </a>
        </p>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
