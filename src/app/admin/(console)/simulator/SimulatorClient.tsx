"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type Gather = { type: "digit" | "number"; finishOnKey?: string; maxDigits?: number } | null;
type Line = { who: "ivr" | "caller" | "note"; text: string };
type Reply = { callId: string; say: string[]; gather: Gather; hangup: boolean; state: { step?: string; picks?: number[]; game?: number } | null; error?: string };

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];

export function SimulatorClient() {
  const [from, setFrom] = useState("0803 456 4412");
  const [fixDraw, setFixDraw] = useState(true);
  const [drawNumber, setDrawNumber] = useState(42);
  const [callId, setCallId] = useState<string | null>(null);
  const [gather, setGather] = useState<Gather>(null);
  const [buf, setBuf] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [step, setStep] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [secs, setSecs] = useState(0);
  const logRef = useRef<HTMLDivElement>(null);
  const live = !!callId;

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [lines]);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [live]);

  async function send(event: "start" | "input" | "timeout" | "end", digits?: string) {
    setBusy(true);
    if (event === "input" && digits !== undefined) setLines((l) => [...l, { who: "caller", text: `pressed ${digits}${gather?.finishOnKey ? " #" : ""}` }]);
    if (event === "timeout") setLines((l) => [...l, { who: "note", text: "Caller stayed silent (timeout)" }]);
    const res = await fetch("/api/admin/simulator", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ callId: callId ?? undefined, from, event, digits, drawNumber: fixDraw ? drawNumber : undefined }),
    });
    const r: Reply = await res.json().catch(() => ({ error: "No response" }) as Reply);
    setBusy(false);
    if (!res.ok || r.error) {
      setLines((l) => [...l, { who: "note", text: r.error ?? "That didn't work." }]);
      return;
    }
    setLines((l) => [...l, ...r.say.map((text) => ({ who: "ivr" as const, text }))]);
    setStep(r.state?.step ?? null);
    if (r.hangup) {
      setLines((l) => [...l, { who: "note", text: "Call ended" }]);
      setCallId(null);
      setGather(null);
    } else {
      setCallId(r.callId);
      setGather(r.gather);
    }
    setBuf("");
  }

  const dial = () => {
    setLines([{ who: "note", text: `Calling from ${from}${fixDraw ? ` · draw fixed at ${drawNumber}` : " · live draw"}` }]);
    setSecs(0);
    setCallId(null);
    void send("start");
  };

  const press = (k: string) => {
    if (!live || busy || !gather) return;
    if (gather.type === "digit") return void send("input", k);
    if (k === (gather.finishOnKey ?? "#")) return buf ? void send("input", buf) : undefined;
    if (k === "*") return setBuf("");
    if (buf.length < (gather.maxDigits ?? 10)) setBuf(buf + k);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (KEYS.includes(e.key)) press(e.key);
      if (e.key === "Enter") press("#");
      if (e.key === "Backspace") setBuf((b) => b.slice(0, -1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const mm = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;

  return (
    <>
      <div className="lh-head">
        <div>
          <div className="lh-eyebrow">Testing</div>
          <h1 className="lh-d" style={{ fontSize: 30, fontWeight: 900, marginTop: 6 }}>Call simulator</h1>
          <p className="lh-muted" style={{ marginTop: 6, maxWidth: 620, fontSize: 14 }}>
            Runs the real call script and game engine. Sandbox only: no money moves, nothing counts in live stats.
            Sandbox prizes show under <Link href="/admin/prizes?sandbox=1" style={{ color: "#FFC21A" }}>Prizes → sandbox</Link>.
          </p>
        </div>
      </div>

      <div className="two" style={{ gridTemplateColumns: "340px minmax(0,1fr)", gap: 18, alignItems: "start" }}>
        <section className="lh-card" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 14 }} aria-label="Phone">
          <label className="lh-field">
            Calling from
            <input className="adm-in" value={from} onChange={(e) => setFrom(e.target.value)} disabled={live} inputMode="tel" />
          </label>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13, fontWeight: 700 }}>
              <button type="button" className={`lh-toggle${fixDraw ? "" : " off"}`} aria-pressed={fixDraw} onClick={() => setFixDraw(!fixDraw)} disabled={live}>
                <span className="sr">Fix the draw number</span>
              </button>
              Fix the draw at
            </label>
            <input className="adm-in" type="number" min={1} max={100} value={drawNumber} onChange={(e) => setDrawNumber(Math.max(1, Math.min(100, Number(e.target.value) || 1)))} disabled={!fixDraw || live} style={{ width: 80, textAlign: "center" }} aria-label="Draw number" />
          </div>
          <p className="lh-muted" style={{ fontSize: 12, margin: 0 }}>Pick {drawNumber} to win. Test accounts: ending 0000 fails the name check, ending 9999 fails the transfer.</p>

          <div style={{ borderRadius: 18, background: "#0B0420", border: "1px solid #261150", padding: "14px 16px", minHeight: 76, display: "flex", flexDirection: "column", justifyContent: "center", gap: 4 }} aria-live="polite">
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
              <span className={live ? "lh-live" : "lh-muted"}>{live ? "On call" : "Idle"}</span>
              <span className="lh-muted">{live ? mm : step ?? ""}</span>
            </div>
            <div className="lh-d" style={{ fontSize: 28, fontWeight: 900, letterSpacing: ".08em", minHeight: 34 }}>
              {buf || <span className="lh-muted" style={{ fontSize: 14, letterSpacing: 0, fontWeight: 600 }}>{live ? (gather?.type === "digit" ? "Press one key" : "Type the number, then #") : "Press Call to start"}</span>}
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
            {KEYS.map((k) => (
              <button key={k} type="button" className="key" onClick={() => press(k)} disabled={!live || busy}>{k}</button>
            ))}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {live ? (
              <>
                <button type="button" className="lh-btn lh-btn-ghost" onClick={() => send("timeout")} disabled={busy}>Stay silent</button>
                <button type="button" className="lh-btn" style={{ background: "#FF6B6B" }} onClick={() => send("end")} disabled={busy}>Hang up</button>
              </>
            ) : (
              <button type="button" className="lh-btn lh-btn-glow" style={{ gridColumn: "1 / -1" }} onClick={dial} disabled={busy}>Call 070 0134 7777</button>
            )}
          </div>
          <p className="lh-muted" style={{ fontSize: 11, margin: 0 }}>Your keyboard works too: digits, Enter for #, Backspace to delete.</p>
        </section>

        <section className="lh-card" style={{ padding: 0, display: "flex", flexDirection: "column", minHeight: 560 }} aria-label="Transcript">
          <div style={{ padding: "14px 18px", borderBottom: "1px solid #261150", display: "flex", justifyContent: "space-between" }}>
            <b>What the caller hears</b>
            {lines.length > 0 && <button type="button" className="lh-btn lh-btn-ghost lh-btn-sm" onClick={() => setLines([])} disabled={live}>Clear</button>}
          </div>
          <div ref={logRef} style={{ padding: 18, display: "flex", flexDirection: "column", gap: 10, overflowY: "auto", maxHeight: 640, flex: 1 }}>
            {!lines.length && <p className="lh-muted" style={{ margin: "auto", textAlign: "center", fontSize: 14 }}>Start a call to see the script play out, line by line.</p>}
            {lines.map((l, i) =>
              l.who === "note" ? (
                <div key={i} className="lh-muted" style={{ textAlign: "center", fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".1em" }}>{l.text}</div>
              ) : (
                <div key={i} className="lh-rise" style={{ alignSelf: l.who === "ivr" ? "flex-start" : "flex-end", maxWidth: "78%", padding: "10px 14px", borderRadius: 16, fontSize: 14, lineHeight: 1.45, background: l.who === "ivr" ? "#200E48" : "linear-gradient(135deg,#FF4D1F,#FF9A1F)", color: "#FBF8FF", borderBottomLeftRadius: l.who === "ivr" ? 4 : 16, borderBottomRightRadius: l.who === "ivr" ? 16 : 4 }}>
                  {l.text}
                </div>
              ),
            )}
          </div>
        </section>
      </div>
    </>
  );
}
