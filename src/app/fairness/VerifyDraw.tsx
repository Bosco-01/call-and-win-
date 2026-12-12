"use client";

import { useEffect, useState } from "react";

type Result = { draw: { minute: string; hash: string; revealed: boolean; number: number | null; secret: string | null }; plays: number; winners: number; matches: boolean | null };

/** Lagos is UTC+1 all year (no DST), so date/time inputs convert with a fixed offset. */
const toLagosParts = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 3_600_000);
  return { date: d.toISOString().slice(0, 10), time: d.toISOString().slice(11, 16) };
};
const fromLagos = (date: string, time: string) => new Date(`${date}T${time}:00+01:00`).toISOString();
const t = (iso: string, sec = false) => new Date(iso).toLocaleTimeString("en-NG", { hour: "numeric", minute: "2-digit", ...(sec ? { second: "2-digit" } : {}), timeZone: "Africa/Lagos" });

async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function VerifyDraw({ nextHash, nextMinute, defaultMinute }: { nextHash: string | null; nextMinute: string; defaultMinute: string }) {
  const init = toLagosParts(defaultMinute);
  const [date, setDate] = useState(init.date);
  const [time, setTime] = useState(init.time);
  const [left, setLeft] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<(Result & { browserMatch: boolean | null }) | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((60_000 - (Date.now() % 60_000)) / 1000)));
    tick();
    const i = setInterval(tick, 1000);
    return () => clearInterval(i);
  }, []);

  async function check(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setRes(null);
    const r = await fetch(`/api/public?minute=${encodeURIComponent(fromLagos(date, time))}`);
    const data = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(data.error ?? "Couldn't find that draw.");
    const d = data as Result;
    // Recompute the fingerprint here in the browser — don't just take our word for it.
    const browserMatch = d.draw.revealed ? (await sha256(`${d.draw.minute}:${d.draw.number}:${d.draw.secret}`)) === d.draw.hash : null;
    setRes({ ...d, browserMatch });
  }

  return (
    <section style={{ padding: "44px 0 20px", display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
        <h2 className="lh-d" style={{ fontSize: "clamp(24px,3vw,36px)", fontWeight: 900 }}>Check a draw</h2>
        <span className="lh-live" title={nextHash ? `Fingerprint for ${t(nextMinute)}: ${nextHash}` : undefined}>
          {left === null ? "Next draw is already sealed" : `Next draw starts in 0:${String(left).padStart(2, "0")}`}
        </span>
      </div>
      <form className="lh-card" style={{ padding: 20, display: "flex", gap: 14, flexWrap: "wrap", alignItems: "flex-end" }} onSubmit={check}>
        <label className="lh-field" style={{ flex: 1, minWidth: 200 }}>Date<input className="w-in" type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
        <label className="lh-field" style={{ flex: 1, minWidth: 200 }}>Minute (Lagos time)<input className="w-in" type="time" value={time} onChange={(e) => setTime(e.target.value)} required /></label>
        <button className="lh-btn" style={{ minHeight: 50 }} disabled={busy}>{busy ? "Checking…" : "Check this draw"}</button>
      </form>
      {err && <div className="err" role="alert">{err}</div>}
      {res && !res.draw.revealed && (
        <div className="lh-card lh-rise" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 8 }} role="status">
          <b>Still sealed — this minute hasn&apos;t ended yet.</b>
          <div className="lh-muted" style={{ fontSize: 13 }}>Its fingerprint is already public:</div>
          <div className="mono" style={{ fontSize: 13, wordBreak: "break-all" }}>{res.draw.hash}</div>
        </div>
      )}
      {res && res.draw.revealed && (
        <div className="lh-card lh-rise" role="status" style={{ padding: 20, display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 16, borderColor: res.browserMatch ? "rgba(94,230,168,.45)" : "rgba(255,107,107,.6)" }}>
          <div>
            <div className="lh-eyebrow" style={{ color: "#B5A8D9" }}>Winning number · {t(res.draw.minute)}</div>
            <div className="lh-d" style={{ fontSize: 44, fontWeight: 900, color: "#FFC21A" }}>{res.draw.number}</div>
            <div className="lh-muted" style={{ fontSize: 12 }}>{res.plays.toLocaleString("en-NG")} plays · {res.winners.toLocaleString("en-NG")} winners</div>
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="lh-eyebrow" style={{ color: "#B5A8D9" }}>Fingerprint (published before {t(res.draw.minute)})</div>
            <div className="mono" style={{ fontSize: 13, wordBreak: "break-all", marginTop: 6 }}>{res.draw.hash}</div>
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="lh-eyebrow" style={{ color: "#B5A8D9" }}>Secret (published after)</div>
            <div className="mono" style={{ fontSize: 13, wordBreak: "break-all", marginTop: 6 }}>{res.draw.number}:{res.draw.secret}</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, fontWeight: 800, color: res.browserMatch ? "#5EE6A8" : "#FF8A8A" }}>
            <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill={res.browserMatch ? "#5EE6A8" : "#FF6B6B"} /><path d={res.browserMatch ? "m7 12.5 3.2 3.2L17 9" : "M8 8l8 8M16 8l-8 8"} fill="none" stroke="#110726" strokeWidth="2.6" strokeLinecap="round" /></svg>
            {res.browserMatch ? "Matches — checked in your browser" : "Doesn't match"}
          </div>
        </div>
      )}
    </section>
  );
}
