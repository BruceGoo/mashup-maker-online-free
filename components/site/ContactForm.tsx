"use client";

import { useState, type FormEvent } from "react";
import { formatMessage, uiStringsFor, type UiStrings } from "../../lib/ui-strings";

// The contact form every site carries. It posts to this site's own Worker
// (/api/_site/contact), which stores the message in the site's D1 table
// and answers with a status this line shows. The status element's
// data-shipsite-status attribute is part of the page contract.
export default function ContactForm() {
  const s: UiStrings = uiStringsFor("en");
  const [status, setStatus] = useState<"idle" | "sending" | "ok" | "error">("idle");
  const [code, setCode] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setStatus("sending");
    try {
      const res = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          path: window.location.pathname,
          email: String(data.get("email") ?? ""),
          message: String(data.get("message") ?? ""),
        }),
      });
      if (res.ok) {
        setStatus("ok");
        form.reset();
      } else {
        setCode(String(res.status));
        setStatus("error");
      }
    } catch {
      setCode("network");
      setStatus("error");
    }
  }

  const statusText =
    status === "ok"
      ? s.contactOk
      : status === "error"
        ? formatMessage(s.contactFail, { code })
        : status === "sending"
          ? s.contactSending
          : "";

  return (
    <form className="contact-form" onSubmit={onSubmit} data-shipsite-contact>
      <div className="field">
        <label htmlFor="contact-email">{s.contactEmail}</label>
        <input
          id="contact-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          className="field-input"
          placeholder="you@example.com"
        />
      </div>
      <div className="field">
        <label htmlFor="contact-message">{s.contactMessage}</label>
        <textarea
          id="contact-message"
          name="message"
          rows={7}
          required
          className="field-input"
          placeholder="What happened, and what should I look at?"
        />
      </div>
      <button type="submit" className="btn btn-primary" disabled={status === "sending"}>
        {status === "sending" ? s.contactSending : s.contactSend}
      </button>
      <p className="contact-status" data-shipsite-status role="status" aria-live="polite">
        {statusText}
      </p>
    </form>
  );
}
