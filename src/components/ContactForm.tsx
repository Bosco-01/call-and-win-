"use client";

import { useState } from "react";

export function ContactForm() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/public", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    const out = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) {
      form.reset();
      setMsg({ ok: true, text: "Thanks — we've got your message and will get back to you soon." });
    } else setMsg({ ok: false, text: out.error ?? "Couldn't send. Please try again." });
  }

  return (
    <form className="lh-card" style={{ padding: "clamp(20px,3vw,30px)", display: "flex", flexDirection: "column", gap: 14 }} onSubmit={submit}>
      <label className="lh-field">Your name<input className="w-in" name="name" placeholder="Full name" required autoComplete="name" /></label>
      <label className="lh-field">Phone you called from<input className="w-in" name="phone" type="tel" placeholder="0803 456 4412" required autoComplete="tel" /></label>
      <label className="lh-field">What happened?<textarea className="w-in" name="message" rows={4} placeholder="Tell us about your call or claim" required /></label>
      {msg && <div className={msg.ok ? "okmsg" : "err"} role="status">{msg.text}</div>}
      <button className="lh-btn" style={{ alignSelf: "flex-start" }} disabled={busy}>{busy ? "Sending…" : "Send message"}</button>
    </form>
  );
}
