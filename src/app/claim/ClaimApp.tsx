"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Logo } from "@/components/stage";

type Prize = {
  id: string;
  ref: string;
  type: "CASH" | "AIRTIME" | "DATA";
  amountKobo: number;
  dataBundle: string | null;
  status: string;
  wonAt: string;
  expiresAt: string;
  source: "GAME" | "LUCKY";
  network: string;
  game: number | null;
  picks: number[];
  luckyMilestone: number | null;
  claimedVia: string | null;
  accountMasked: string | null;
  bankName: string | null;
};
type Bank = { code: string; name: string };
type ListData = { masked: string; claimable: Prize[]; recent: Prize[]; banks: Bank[]; others: Bank[]; claimWindowHours: number };
type Screen = "loading" | "number" | "code" | "prizes" | "nothing" | "bank" | "paying" | "paid" | "credited";

const naira = (k: number) => "₦" + Math.round(k / 100).toLocaleString("en-NG");
const NET: Record<string, string> = { MTN: "MTN", AIRTEL: "Airtel", GLO: "Glo", NINE_MOBILE: "9mobile", UNKNOWN: "" };
const BANK_COLORS = ["#1DCF9F", "#7B3FE4", "#0357EE", "#FF8F00"];
const lagos = (iso: string, withDay = true) => {
  const d = new Date(iso);
  const day = new Date(d.getTime() + 3_600_000).toISOString().slice(0, 10) === new Date(Date.now() + 3_600_000).toISOString().slice(0, 10) ? "Today" : d.toLocaleDateString("en-NG", { day: "numeric", month: "short", timeZone: "Africa/Lagos" });
  const t = d.toLocaleTimeString("en-NG", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" });
  return withDay ? `${day} ${t}` : t;
};
const prizeText = (p: Prize) => (p.type === "DATA" ? `${(p.dataBundle ?? "Data").split(" · ")[0]}${NET[p.network] ? ` · ${NET[p.network]}` : ""}` : naira(p.amountKobo));
const origin = (p: Prize) => (p.source === "LUCKY" ? `LUCKY ${p.luckyMilestone}TH CALLER` : `PICK ${p.game ?? ""}`);

async function api<T = Record<string, unknown>>(body: object): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  const r = await fetch("/api/claim", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({ error: "Something went wrong." })) };
}

function Back({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="lh-back" aria-label="Back" onClick={onClick}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
    </button>
  );
}
function Top({ back, right }: { back?: () => void; right?: React.ReactNode }) {
  return (
    <div className="lh-top">
      {back ? <Back onClick={back} /> : <Link href="/" className="lh-logo" aria-label="Call and Win home"><Logo size={17} /></Link>}
      {back && <Link href="/" className="lh-logo" aria-label="Call and Win home"><Logo size={17} /></Link>}
      {right ?? <div style={{ width: 44 }} />}
    </div>
  );
}
function Steps({ n }: { n: number }) {
  return <div className="lh-steps" aria-label={`Step ${n} of 4`}>{[1, 2, 3, 4].map((i) => <i key={i} className={i <= n ? "on" : undefined} />)}</div>;
}
function Tick({ color }: { color: string }) {
  return <svg width="44" height="44" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill={color} /><path className="c-tick" d="m7 12.5 3.2 3.2L17 9" fill="none" stroke="#110726" strokeWidth="2.4" strokeLinecap="round" /></svg>;
}

export function ClaimApp({ dial, tel }: { dial: string; tel: string }) {
  const [screen, setScreen] = useState<Screen>("loading");
  const [phone, setPhone] = useState("");
  const [masked, setMasked] = useState("");
  const [code, setCode] = useState(["", "", "", "", "", ""]);
  const [wait, setWait] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState<ListData | null>(null);
  const [bank, setBank] = useState<string | null>(null);
  const [account, setAccount] = useState("");
  const [found, setFound] = useState<{ accountName: string; bankName: string; bankCode: string } | null>(null);
  const [looking, setLooking] = useState(false);
  const [payStep, setPayStep] = useState(1);
  const [paid, setPaid] = useState<{ paidKobo: number; paid: number; failed: number; bankName: string; accountName: string; prizes: Prize[] } | null>(null);
  const [credited, setCredited] = useState<Prize[]>([]);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  const cash = useMemo(() => list?.claimable.filter((p) => p.type === "CASH") ?? [], [list]);
  const credits = useMemo(() => list?.claimable.filter((p) => p.type !== "CASH") ?? [], [list]);
  const cashTotal = cash.reduce((a, p) => a + p.amountKobo, 0);
  const hours = list?.claimWindowHours ?? 12;

  async function load(): Promise<boolean> {
    const r = await api<ListData>({ action: "list" });
    if (!r.ok) return false;
    setList(r.data);
    setMasked(r.data.masked);
    setScreen(r.data.claimable.length ? "prizes" : "nothing");
    return true;
  }

  useEffect(() => {
    void load().then((ok) => !ok && setScreen("number"));
  }, []);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  // Bank-name check as soon as we have a bank and 10 digits.
  useEffect(() => {
    setFound(null);
    if (!bank || account.length !== 10) return;
    let live = true;
    setLooking(true);
    setErr(null);
    void api<{ accountName: string; bankName: string; bankCode: string }>({ action: "lookup", bank, account }).then((r) => {
      if (!live) return;
      setLooking(false);
      if (r.ok) setFound(r.data);
      else setErr(r.data.error ?? "We couldn't check that account.");
    });
    return () => {
      live = false;
    };
  }, [bank, account]);

  async function sendCode(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setErr(null);
    const r = await api<{ phone: string; masked: string }>({ action: "start", phone });
    setBusy(false);
    if (!r.ok) return setErr(r.data.error ?? "Couldn't send the code.");
    setMasked(r.data.masked);
    setCode(["", "", "", "", "", ""]);
    setWait(30);
    setScreen("code");
    setTimeout(() => otpRefs.current[0]?.focus(), 50);
  }

  async function verify(digits = code.join("")) {
    if (digits.length !== 6) return;
    setBusy(true);
    setErr(null);
    const r = await api({ action: "verify", phone, code: digits });
    if (!r.ok) {
      setBusy(false);
      setErr(r.data.error ?? "That code didn't work.");
      setCode(["", "", "", "", "", ""]);
      otpRefs.current[0]?.focus();
      return;
    }
    await load();
    setBusy(false);
  }

  function typeDigit(i: number, v: string) {
    const digits = v.replace(/\D/g, "");
    if (digits.length > 1) {
      // Pasted or autofilled the whole code.
      const next = digits.slice(0, 6).split("");
      const full = [...next, ...Array(6 - next.length).fill("")];
      setCode(full);
      if (next.length === 6) void verify(next.join(""));
      else otpRefs.current[next.length]?.focus();
      return;
    }
    const next = [...code];
    next[i] = digits;
    setCode(next);
    if (digits && i < 5) otpRefs.current[i + 1]?.focus();
    if (next.every(Boolean)) void verify(next.join(""));
  }

  async function pay() {
    if (!found) return;
    setScreen("paying");
    setPayStep(1);
    setErr(null);
    const t1 = setTimeout(() => setPayStep(2), 900);
    const paidPrizes = cash;
    const r = await api<{ paid: number; failed: number; paidKobo: number; accountName: string; bankName: string }>({ action: "pay", bank: found.bankCode, account });
    clearTimeout(t1);
    if (!r.ok || r.data.paid === 0) {
      setErr(r.ok ? "Your bank didn't accept the transfer. Your prize is safe — we'll retry automatically, or you can try another account." : (r.data.error ?? "Payment didn't go through."));
      await load();
      setScreen("prizes");
      return;
    }
    setPayStep(3);
    await new Promise((res) => setTimeout(res, 700));
    setPaid({ ...r.data, prizes: paidPrizes });
    setScreen("paid");
    void api<ListData>({ action: "list" }).then((x) => x.ok && setList(x.data));
  }

  async function credit() {
    setBusy(true);
    setErr(null);
    const items = credits;
    const r = await api<{ results: { ref: string; ok: boolean }[] }>({ action: "credit" });
    setBusy(false);
    if (!r.ok) return setErr(r.data.error ?? "Couldn't credit your line.");
    const okRefs = new Set(r.data.results.filter((x) => x.ok).map((x) => x.ref));
    if (!okRefs.size) return setErr("Your network didn't accept the top-up. We'll retry automatically — it stays in your list until it lands.");
    setCredited(items.filter((p) => okRefs.has(p.ref)));
    setScreen("credited");
    void api<ListData>({ action: "list" }).then((x) => x.ok && setList(x.data));
  }

  async function signOut() {
    await api({ action: "logout" });
    setList(null);
    setPhone("");
    setScreen("number");
  }

  const CallAgain = ({ label = "Call again" }: { label?: string }) => <a href={tel} className="lh-btn lh-btn-glow lh-btn-block">{label} · {dial}</a>;

  return (
    <main className="claim lh lh-stage">
      <div className="lh-glowbg" />

      {screen === "loading" && (
        <div style={{ margin: "auto", display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }} aria-busy="true">
          <svg className="lh-spin" width="64" height="64" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26" fill="none" stroke="#261150" strokeWidth="5" /><circle cx="32" cy="32" r="26" fill="none" stroke="#FF4D1F" strokeWidth="5" strokeLinecap="round" strokeDasharray="50 200" /></svg>
          <span className="lh-muted" style={{ fontSize: 13 }}>Opening your prizes…</span>
        </div>
      )}

      {screen === "number" && (
        <form onSubmit={sendCode} style={{ display: "contents" }}>
          <Top back={() => (window.location.href = "/")} />
          <Steps n={1} />
          <div className="lh-rise" style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 8 }}>
            <div className="lh-eyebrow">Claim a prize</div>
            <h1 className="lh-d" style={{ fontSize: 32, fontWeight: 900, lineHeight: 1.05 }}>Which number did you call from?</h1>
            <p style={{ fontSize: 14, color: "#DCD3F2", lineHeight: 1.5 }}>Your prizes are tied to the line you played on. We&apos;ll text it a 6-digit code to check it&apos;s you.</p>
          </div>
          <label className="lh-field" style={{ marginTop: 6 }}>
            Phone number
            <div style={{ display: "flex", gap: 8 }}>
              <span style={{ minHeight: 56, padding: "0 14px", borderRadius: 16, background: "#1A0B3A", border: "1.5px solid #3F2478", display: "flex", alignItems: "center", gap: 8, fontWeight: 800, fontSize: 15 }}><span style={{ fontSize: 10, letterSpacing: ".1em", color: "#B5A8D9" }}>NG</span>+234</span>
              <input className="lh-input" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="803 456 4412" value={phone} onChange={(e) => setPhone(e.target.value)} autoFocus required style={{ flex: 1, minWidth: 0 }} />
            </div>
          </label>
          {err && <div className="err shake" role="alert">{err}</div>}
          <div className="lh-card" style={{ padding: "14px 16px", display: "flex", gap: 12, alignItems: "flex-start" }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFC21A" strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ flex: "0 0 auto", marginTop: 1 }}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
            <div style={{ fontSize: 13, color: "#DCD3F2", lineHeight: 1.5 }}><b style={{ color: "#FBF8FF" }}>Prizes wait {hours} hours.</b> Anything you won but couldn&apos;t finish claiming on the call is here until then.</div>
          </div>
          <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 12 }}>
            <button className="lh-btn lh-btn-glow lh-btn-block" disabled={busy || phone.replace(/\D/g, "").length < 10}>{busy ? "Sending…" : "Send my code"}</button>
            <p style={{ textAlign: "center", fontSize: 12, color: "#B5A8D9" }}>This code is the only SMS we&apos;ll ever send you.</p>
          </div>
        </form>
      )}

      {screen === "code" && (
        <>
          <Top back={() => { setErr(null); setScreen("number"); }} />
          <Steps n={2} />
          <div className="lh-rise" style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 8 }}>
            <div className="lh-eyebrow">Check it&apos;s you</div>
            <h1 className="lh-d" style={{ fontSize: 32, fontWeight: 900, lineHeight: 1.05 }}>Enter the 6-digit code</h1>
            <p style={{ fontSize: 14, color: "#DCD3F2", lineHeight: 1.5 }}>
              Sent by SMS to <b style={{ color: "#FBF8FF" }}>{masked}</b>.{" "}
              <button type="button" onClick={() => setScreen("number")} style={{ background: "none", border: 0, padding: 0, color: "#FFC21A", fontWeight: 700 }}>Change number</button>
            </p>
          </div>
          <div role="group" aria-label="6-digit code" className={`otp${err ? " shake" : ""}`} style={{ marginTop: 6 }}>
            {code.map((d, i) => (
              <input
                key={i}
                ref={(el) => { otpRefs.current[i] = el; }}
                className={d ? "filled" : undefined}
                inputMode="numeric"
                autoComplete={i === 0 ? "one-time-code" : "off"}
                aria-label={`Digit ${i + 1}`}
                value={d}
                maxLength={i === 0 ? 6 : 1}
                disabled={busy}
                onChange={(e) => typeDigit(i, e.target.value)}
                onKeyDown={(e) => { if (e.key === "Backspace" && !d && i > 0) otpRefs.current[i - 1]?.focus(); }}
              />
            ))}
          </div>
          {err && <div className="err" role="alert">{err}</div>}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13 }}>
            <span style={{ color: "#B5A8D9" }}>Didn&apos;t get it?</span>
            {wait > 0 ? (
              <span style={{ color: "#B5A8D9" }}>Send again in <b className="lh-d" style={{ color: "#FBF8FF" }}>0:{String(wait).padStart(2, "0")}</b></span>
            ) : (
              <button type="button" onClick={() => sendCode()} disabled={busy} style={{ background: "none", border: 0, padding: 0, color: "#FFC21A", fontWeight: 800 }}>Send a new code</button>
            )}
          </div>
          <div className="lh-card" style={{ padding: "14px 16px", fontSize: 13, color: "#DCD3F2", lineHeight: 1.5 }}>We never ask for your code on the phone or WhatsApp. Only type it here.</div>
          <div style={{ marginTop: "auto" }}>
            <button type="button" className="lh-btn lh-btn-glow lh-btn-block" disabled={busy || code.some((d) => !d)} onClick={() => verify()}>{busy ? "Checking…" : "Verify & see my prizes"}</button>
          </div>
        </>
      )}

      {screen === "prizes" && list && (
        <>
          <Top right={<button type="button" className="lh-chip ok" onClick={signOut} title="Not you? Sign out" style={{ border: 0 }}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>{masked}</button>} />
          <Steps n={3} />
          <div className="lh-rise">
            <div className="lh-eyebrow">Waiting for you</div>
            <h1 className="lh-d" style={{ fontSize: 30, fontWeight: 900, lineHeight: 1.05, marginTop: 8 }}>
              {list.claimable.length} prize{list.claimable.length === 1 ? "" : "s"}
              {cashTotal > 0 && <> · <span className="lh-grad">{naira(cashTotal)}</span></>}
              {credits.length > 0 && <><br />+ {credits.map(prizeText).join(" + ")}</>}
            </h1>
          </div>
          {err && <div className="err" role="alert">{err}</div>}
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {list.claimable.map((p, i) => {
              const total = hours * 3_600_000;
              const leftMs = new Date(p.expiresAt).getTime() - Date.now();
              const leftH = Math.max(0, Math.floor(leftMs / 3_600_000));
              const color = p.type === "CASH" ? "#FFC21A" : p.type === "AIRTIME" ? "#FF8F00" : "#FF4D1F";
              if (i === 0 && p.type === "CASH") {
                return (
                  <div key={p.id} className="lh-card c-in" style={{ padding: 16, display: "flex", alignItems: "center", gap: 14, background: "linear-gradient(135deg,#33176B,#1D0C42)", borderColor: "#3B2366" }}>
                    <div style={{ position: "relative", width: 58, height: 58, flex: "0 0 auto" }}>
                      <svg width="58" height="58" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="26" fill="none" stroke="#261150" strokeWidth="5" /><circle cx="30" cy="30" r="26" fill="none" stroke="url(#lhr)" strokeWidth="5" strokeLinecap="round" strokeDasharray="163" strokeDashoffset={163 - 163 * Math.max(0, Math.min(1, leftMs / total))} transform="rotate(-90 30 30)" /><defs><linearGradient id="lhr"><stop offset="0" stopColor="#FF4D1F" /><stop offset="1" stopColor="#FFC21A" /></linearGradient></defs></svg>
                      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontSize: 10, fontWeight: 800, lineHeight: 1.1, textAlign: "center" }}>{leftH > 0 ? `${leftH}h` : `${Math.max(1, Math.floor(leftMs / 60_000))}m`}<br /><span style={{ color: "#B5A8D9", fontWeight: 600 }}>left</span></div>
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 10, letterSpacing: ".16em", fontWeight: 800, color }}>CASH · {origin(p)}</div>
                      <div className="lh-d" style={{ fontSize: 28, fontWeight: 900, lineHeight: 1.1 }}>{naira(p.amountKobo)}</div>
                      <div style={{ fontSize: 11, color: "#B5A8D9" }}>{lagos(p.wonAt)}{p.picks.length ? ` · ${p.picks.join(" · ")}` : ""}{p.status === "FAILED" ? " · last transfer failed" : ""}</div>
                    </div>
                  </div>
                );
              }
              return (
                <div key={p.id} className="lh-card c-in" style={{ padding: "14px 16px", display: "flex", alignItems: "center", gap: 14, animationDelay: `${i * 0.08}s` }}>
                  <span style={{ width: 44, height: 44, borderRadius: 14, background: `${color}29`, color, display: "grid", placeItems: "center", flex: "0 0 auto" }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                      <path d={p.type === "CASH" ? "M3 7h18v10H3zM7 12h.01M17 12h.01M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" : p.type === "AIRTIME" ? "M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3A2 2 0 0 1 18.5 19.5 15 15 0 0 1 4.5 5.5a2 2 0 0 1 2-2Z" : "M2 9a15 15 0 0 1 20 0M5.5 12.5a10 10 0 0 1 13 0M9 16a5 5 0 0 1 6 0M12 19.5h.01"} />
                    </svg>
                  </span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 10, letterSpacing: ".16em", fontWeight: 800, color }}>{p.type} · {origin(p)}</div>
                    <div style={{ fontWeight: 800, fontSize: 17 }}>{prizeText(p)}{p.type === "AIRTIME" ? " airtime" : ""}</div>
                    <div style={{ fontSize: 11, color: "#B5A8D9" }}>Expires {lagos(p.expiresAt, false)}{p.status === "FAILED" ? " · retrying" : ""}</div>
                  </div>
                </div>
              );
            })}
            {list.recent.filter((p) => p.status === "EXPIRED").slice(0, 2).map((p) => (
              <div key={p.id} style={{ borderRadius: 20, border: "1px dashed #3F2478", padding: "12px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", opacity: 0.6 }}>
                <div><div style={{ fontSize: 10, letterSpacing: ".16em", fontWeight: 800, color: "#B5A8D9" }}>{p.type} · EXPIRED</div><div style={{ fontWeight: 700, fontSize: 15, textDecoration: "line-through" }}>{prizeText(p)}</div></div>
                <span className="lh-chip">Over {hours} hours</span>
              </div>
            ))}
          </div>
          <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
            {cash.length > 0 && <button type="button" className="lh-btn lh-btn-glow lh-btn-block" onClick={() => { setErr(null); setScreen("bank"); }}>Send {naira(cashTotal)} to my bank</button>}
            {credits.length > 0 && <button type="button" className={`lh-btn ${cash.length ? "lh-btn-ghost" : "lh-btn-glow"} lh-btn-block`} disabled={busy} onClick={credit}>{busy ? "Crediting…" : `Credit ${credits.some((p) => p.type === "AIRTIME") && credits.some((p) => p.type === "DATA") ? "airtime & data" : credits[0].type === "DATA" ? "data" : "airtime"} to my line`}</button>}
          </div>
        </>
      )}

      {screen === "nothing" && list && (
        <>
          <div className="c-spot" />
          <Top right={<button type="button" className="lh-chip" onClick={signOut} style={{ border: 0 }}>{masked} · Sign out</button>} />
          <div style={{ margin: "120px auto 0", width: 170, height: 46, borderRadius: "50%", background: "radial-gradient(ellipse,#33176B,#1A0B3A 70%)", border: "1px solid #3F2478", boxShadow: "0 0 50px rgba(255, 194, 26,.15)" }} />
          <div style={{ textAlign: "center", display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }} className="lh-rise">
            <h1 className="lh-d" style={{ fontSize: 26, fontWeight: 900, lineHeight: 1.1 }}>No prizes waiting<br />on this number</h1>
            <p style={{ fontSize: 14, color: "#DCD3F2", lineHeight: 1.5 }}>Prizes stay here for {hours} hours after a win. Anything older has expired, and anything you claimed on the call is already paid.</p>
          </div>
          {list.recent.length > 0 && (
            <div className="lh-card" style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 10, fontSize: 13 }}>
              {list.recent.slice(0, 4).map((p) => (
                <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                  <span className="lh-muted">{lagos(p.wonAt)}</span>
                  <span className={`lh-chip ${p.status === "EXPIRED" ? "" : p.status === "PROCESSING" ? "gold" : "ok"}`}>
                    {p.status === "EXPIRED" ? "Expired" : p.status === "PROCESSING" ? "On its way" : p.claimedVia === "CALL" ? (p.type === "CASH" ? "Paid on the call" : "Credited on the call") : p.type === "CASH" ? "Paid" : "Credited"} · {prizeText(p)}
                  </span>
                </div>
              ))}
            </div>
          )}
          <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
            <CallAgain label="Try your luck" />
            <Link href="/#support" className="lh-btn lh-btn-ghost lh-btn-block">Something wrong? Contact support</Link>
          </div>
        </>
      )}

      {screen === "bank" && list && (
        <>
          <Top back={() => setScreen("prizes")} />
          <Steps n={4} />
          <div className="lh-rise">
            <div className="lh-eyebrow">Get paid</div>
            <h1 className="lh-d" style={{ fontSize: 28, fontWeight: 900, lineHeight: 1.08, marginTop: 8 }}>Where should we send <span className="lh-grad">{naira(cashTotal)}</span>?</h1>
          </div>
          <div role="group" aria-label="Bank" style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 10 }}>
            {[...list.banks, { code: "other", name: "Other bank" }].map((b, i) => {
              const on = b.code === "other" ? bank !== null && !list.banks.some((x) => x.code === bank) : bank === b.code;
              return (
                <button key={b.code} type="button" className="bankbtn" aria-pressed={on} onClick={() => setBank(b.code === "other" ? "auto" : b.code)}>
                  <span className="bankmark" style={{ background: BANK_COLORS[i % 4] }}>{b.code === "other" ? "+" : b.name[0]}</span>
                  <span style={{ fontSize: 14 }}>{b.name}</span>
                </button>
              );
            })}
          </div>
          {bank !== null && !list.banks.some((x) => x.code === bank) && (
            <label className="lh-field">
              Which bank?
              <select className="lh-input" value={bank} onChange={(e) => setBank(e.target.value)}>
                <option value="auto">Find it from my account number</option>
                {list.others.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
              </select>
            </label>
          )}
          <label className="lh-field">
            Account number (10 digits)
            <input className="lh-input" inputMode="numeric" autoComplete="off" maxLength={10} placeholder="0123456789" value={account} onChange={(e) => setAccount(e.target.value.replace(/\D/g, "").slice(0, 10))} />
          </label>
          {looking && <div className="lh-muted" style={{ fontSize: 13 }} role="status">Checking the name with the bank…</div>}
          {err && !looking && <div className="err" role="alert">{err}</div>}
          {found && (
            <div className="lh-card c-in" style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 8, borderColor: "rgba(94,230,168,.4)", background: "rgba(94,230,168,.06)" }} role="status">
              <div style={{ display: "flex", alignItems: "center", gap: 10, fontWeight: 800, color: "#5EE6A8", fontSize: 14 }}>
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#5EE6A8" /><path d="m7 12.5 3.2 3.2L17 9" fill="none" stroke="#110726" strokeWidth="2.6" strokeLinecap="round" /></svg>
                {found.accountName.toUpperCase()}
              </div>
              <div style={{ fontSize: 12, color: "#DCD3F2", lineHeight: 1.5 }}>That&apos;s the name {found.bankName} has for this account. Only pay if it&apos;s yours.</div>
            </div>
          )}
          {cash.length > 1 && <div style={{ fontSize: 12, color: "#B5A8D9", lineHeight: 1.5 }}>All {cash.length} cash prizes go to this same account.</div>}
          <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
            <button type="button" className="lh-btn lh-btn-glow lh-btn-block" disabled={!found} onClick={pay}>Yes, pay this account</button>
            {found && <button type="button" className="lh-btn lh-btn-ghost lh-btn-block" onClick={() => { setFound(null); setAccount(""); }}>That&apos;s not my name</button>}
          </div>
        </>
      )}

      {screen === "paying" && found && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 22, flex: 1 }} aria-live="polite">
          <div className="lh-spot" style={{ left: -80 }} />
          <div className="lh-spot r" style={{ right: -80 }} />
          <div className="lh-top" style={{ width: "100%" }}><span className="lh-logo"><Logo size={17} /></span><span className="lh-chip gold">Paying</span></div>
          <div style={{ position: "relative", width: 200, height: 200, marginTop: 30, display: "grid", placeItems: "center" }}>
            <div className="lh-ring" style={{ position: "absolute", inset: 0, borderRadius: "50%", border: "1.5px solid #FF4D1F" }} />
            <div className="lh-ring r2" style={{ position: "absolute", inset: 0, borderRadius: "50%", border: "1.5px solid #FFC21A" }} />
            <svg className="lh-spin" width="170" height="170" viewBox="0 0 170 170" aria-hidden="true" style={{ position: "absolute", animationDuration: "1.4s" }}><defs><linearGradient id="l6g" x1="0" x2="1"><stop offset="0" stopColor="#FF4D1F" /><stop offset="1" stopColor="#FFC21A" /></linearGradient></defs><circle cx="85" cy="85" r="78" fill="none" stroke="#261150" strokeWidth="6" /><circle cx="85" cy="85" r="78" fill="none" stroke="url(#l6g)" strokeWidth="6" strokeLinecap="round" strokeDasharray="140 360" /></svg>
            <div style={{ width: 120, height: 120, borderRadius: "50%", background: "#1A0B3A", border: "1px solid #3F2478", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
              <div className="lh-d" style={{ fontSize: 22, fontWeight: 900 }}><span className="lh-grad">{naira(cashTotal)}</span></div>
              <div style={{ fontSize: 11, color: "#B5A8D9" }}>to {found.bankName} ••{account.slice(-2)}</div>
            </div>
          </div>
          <h1 className="lh-d" style={{ fontSize: 24, fontWeight: 900, textAlign: "center", lineHeight: 1.15 }}>Sending your money…</h1>
          <div className="lh-card" style={{ width: "100%", padding: 16, display: "flex", flexDirection: "column", gap: 14 }}>
            {[`Name checked with ${found.bankName}`, "Transfer sent", `${found.bankName} confirms`].map((label, i) => (
              <div key={label} className={`c-step${payStep > i ? " on" : ""}`} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span className="c-dot">{payStep > i ? "✓" : i + 1}</span><span style={{ fontWeight: 700 }}>{label}</span>
              </div>
            ))}
            <div style={{ height: 6, borderRadius: 6, background: "#261150", overflow: "hidden" }}><div className="c-fill" style={{ width: `${payStep * 33.3}%` }} /></div>
          </div>
          <p style={{ fontSize: 12, color: "#B5A8D9", textAlign: "center", lineHeight: 1.5 }}>If anything fails, your prize stays safe and claimable for {hours} hours — on this page or by calling back.</p>
        </div>
      )}

      {screen === "paid" && paid && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16, flex: 1 }}>
          <div className="lh-glowbg" style={{ background: "radial-gradient(60% 35% at 50% 24%,rgba(255, 77, 31,.3),transparent 70%)" }} />
          <div className="lh-top" style={{ width: "100%" }}><Link href="/" className="lh-logo" aria-label="Call and Win home"><Logo size={17} /></Link><span className="lh-chip ok">Paid</span></div>
          <div style={{ position: "relative", width: 156, height: 156, marginTop: 6 }}>
            <div className="lh-seal" style={{ position: "absolute", inset: 0, borderRadius: "50%", background: "conic-gradient(from 0deg,#FF4D1F,#FF8F00,#FFC21A,#FF8F00,#FF4D1F)", display: "grid", placeItems: "center" }}>
              <div style={{ width: 132, height: 132, borderRadius: "50%", background: "#110726", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="#FFC21A" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
                <div className="lh-d" style={{ fontSize: 13, fontWeight: 800, color: "#FFC21A" }}>PAID</div>
              </div>
            </div>
            {[["#FFC21A", "-100px", "-80px", "200deg"], ["#FF4D1F", "105px", "-70px", "-180deg"], ["#FF8F00", "-90px", "90px", "140deg"], ["#FBF8FF", "95px", "85px", "260deg"], ["#FFC21A", "0px", "-120px", "90deg"], ["#FF4D1F", "-30px", "120px", "300deg"]].map(([c, x, y, r], i) => (
              <span key={i} className="lh-burst" style={{ left: 76, top: 76, background: c, ["--x" as string]: x, ["--y" as string]: y, ["--r" as string]: r } as React.CSSProperties} />
            ))}
          </div>
          <div style={{ textAlign: "center" }}>
            <div className="lh-d" style={{ fontSize: 42, fontWeight: 900, lineHeight: 1 }}><span className="lh-grad">{naira(paid.paidKobo)}</span></div>
            <div style={{ fontSize: 14, color: "#DCD3F2", marginTop: 6 }}>is on its way to {paid.bankName} •••• {account.slice(-4)}</div>
          </div>
          <div className="lh-card" style={{ width: "100%", padding: "14px 16px", display: "flex", flexDirection: "column", gap: 9, fontSize: 13 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}><span className="lh-muted">Name checked</span><b>{paid.accountName}</b></div>
            {paid.prizes[0] && <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}><span className="lh-muted">Won on</span><b>{paid.prizes[0].game ? `Pick ${paid.prizes[0].game}` : "Lucky caller"} · {lagos(paid.prizes[0].wonAt).toLowerCase()}</b></div>}
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}><span className="lh-muted">Reference</span><b>{paid.prizes.map((p) => p.ref).join(", ")}</b></div>
            {paid.failed > 0 && <div className="err">{paid.failed} transfer{paid.failed > 1 ? "s" : ""} didn&apos;t go through — we&apos;ll retry automatically.</div>}
          </div>
          {list && list.claimable.some((p) => p.type !== "CASH") && (
            <button type="button" onClick={() => setScreen("prizes")} className="lh-card" style={{ width: "100%", padding: "14px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", background: "linear-gradient(90deg,#33176B,#1D0C42)", borderColor: "#3B2366", color: "inherit", textAlign: "left" }}>
              <div><div className="lh-eyebrow" style={{ fontSize: 10 }}>Still waiting</div><div style={{ fontWeight: 800, marginTop: 4 }}>{list.claimable.filter((p) => p.type !== "CASH").map((p) => `${prizeText(p)}${p.type === "AIRTIME" ? " airtime" : ""}`).join(" + ")}</div></div>
              <span style={{ fontWeight: 800, color: "#FFC21A" }}>Credit →</span>
            </button>
          )}
          <div style={{ marginTop: "auto", width: "100%" }}><CallAgain /></div>
        </div>
      )}

      {screen === "credited" && (
        <>
          <div className="lh-spot" style={{ right: -120, opacity: 0.7 }} />
          <Top back={() => void load()} />
          <div className="lh-rise" style={{ marginTop: 6 }}>
            <div className="lh-eyebrow">Done</div>
            <h1 className="lh-d" style={{ fontSize: 30, fontWeight: 900, lineHeight: 1.06, marginTop: 8 }}>Topped up on <span className="lh-grad">{masked}</span></h1>
            {credited.some((p) => p.type === "DATA") && NET[credited[0].network] && <p style={{ fontSize: 14, color: "#DCD3F2", marginTop: 8 }}>We found your network ({NET[credited[0].network]}) and sent the matching bundle.</p>}
          </div>
          {credited.map((p, i) => {
            const color = p.type === "AIRTIME" ? "#FF8F00" : "#FF4D1F";
            return (
              <div key={p.id} className={`lh-card c-in${i ? " b" : ""}`} style={{ padding: 18, display: "flex", alignItems: "center", gap: 14 }}>
                <Tick color={color} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 10, letterSpacing: ".16em", fontWeight: 800, color }}>{p.type} CREDITED</div>
                  <div className="lh-d" style={{ fontSize: 26, fontWeight: 900 }}>{p.type === "DATA" ? (p.dataBundle ?? "Data").split(" · ")[0] : naira(p.amountKobo)}</div>
                  <div style={{ fontSize: 11, color: "#B5A8D9" }}>{p.type === "DATA" && p.dataBundle?.includes(" · ") ? `${NET[p.network]} · valid ${p.dataBundle.split(" · ")[1]} · ` : ""}ref {p.ref}</div>
                </div>
              </div>
            );
          })}
          <div className="lh-card" style={{ padding: "14px 16px", fontSize: 13, color: "#DCD3F2", lineHeight: 1.5 }}>If a top-up ever fails, we retry automatically and keep the prize in your list until it lands.</div>
          <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
            <CallAgain label="Play again" />
            <button type="button" className="lh-btn lh-btn-ghost lh-btn-block" onClick={() => void load()}>Back to my prizes</button>
          </div>
        </>
      )}
    </main>
  );
}
