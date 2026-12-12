"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

export type CallRow = {
  id: string;
  phone: string;
  rawPhone: string | null;
  network: string;
  startedAt: string;
  durationSec: number | null;
  billedMinutes: number | null;
  dayCount: number | null;
  plays: number;
  wins: number;
  endReason: string | null;
  live: boolean;
  transcript: { who: "ivr" | "caller"; text: string; at: string }[];
};
export type FlagRow = { id: string; kind: string; subject: string; details: string; createdAt: string };
export type BlockRow = { phone: string; raw: string; reason: string | null; at: string | null };

const time = (iso: string) => new Date(iso).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" });
const dur = (s: number | null) => (s == null ? "—" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);
const FLAG_LABEL: Record<string, string> = { dialler: "Auto-dialler pattern", shared_account: "One account, many numbers" };

export function CallsClient({ calls, flags, blocked, canBlock, sim }: { calls: CallRow[]; flags: FlagRow[]; blocked: BlockRow[]; canBlock: boolean; sim: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [newBlock, setNewBlock] = useState("");
  const [reason, setReason] = useState("");

  const list = useMemo(() => {
    const n = q.replace(/\s/g, "").toLowerCase();
    return calls.filter((c) => !n || (c.rawPhone ?? c.phone).replace(/\s/g, "").includes(n));
  }, [calls, q]);
  const call = calls.find((c) => c.id === sel) ?? null;

  async function post(url: string, body: object, done: string) {
    setBusy(true);
    setMsg(null);
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    setMsg(res.ok ? { ok: true, text: done } : { ok: false, text: data.error ?? "That didn't work." });
    if (res.ok) router.refresh();
    return res.ok;
  }

  return (
    <>
      <div className="lh-head">
        <div>
          <div className="lh-eyebrow">Operations</div>
          <h1 className="lh-d" style={{ fontSize: 30, fontWeight: 900, marginTop: 6 }}>Calls &amp; fraud</h1>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <label>
            <span className="sr">Search by number</span>
            <input className="adm-in" style={{ width: 240, borderRadius: 999 }} placeholder="Search by number" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <Link href={sim ? "/admin/calls" : "/admin/calls?sim=1"} className="lh-btn lh-btn-ghost lh-btn-sm">{sim ? "Show real calls" : "Show simulator calls"}</Link>
        </div>
      </div>
      {msg && <div className={msg.ok ? "okmsg" : "err"} role="status">{msg.text}</div>}

      {flags.length > 0 && (
        <section style={{ display: "flex", flexDirection: "column", gap: 10 }} aria-label="Open fraud flags">
          <h2 className="lh-d" style={{ fontSize: 18, fontWeight: 900 }}>Needs a look <span className="lh-chip bad" style={{ marginLeft: 8 }}>{flags.length}</span></h2>
          <div className="g3" style={{ gap: 12 }}>
            {flags.map((f) => (
              <div key={f.id} className="lh-card" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8, borderColor: "#FF6B6B55" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                  <b style={{ color: "#FF9B9B" }}>{FLAG_LABEL[f.kind] ?? f.kind}</b>
                  <span className="lh-muted">{time(f.createdAt)}</span>
                </div>
                <div className="lh-d" style={{ fontWeight: 900, fontSize: 18 }}>{f.subject}</div>
                <div className="lh-muted" style={{ fontSize: 13 }}>{f.details}</div>
                {canBlock && (
                  <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                    <button type="button" className="lh-btn lh-btn-sm" disabled={busy} onClick={() => post(`/api/admin/flags/${f.id}`, { action: "act" }, f.kind === "dialler" ? "Number blocked." : "Marked as handled.")}>{f.kind === "dialler" ? "Block number" : "Mark handled"}</button>
                    <button type="button" className="lh-btn lh-btn-ghost lh-btn-sm" disabled={busy} onClick={() => post(`/api/admin/flags/${f.id}`, { action: "dismiss" }, "Flag dismissed.")}>Dismiss</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="two" style={{ gridTemplateColumns: "minmax(0,1fr) 360px", gap: 16, alignItems: "start" }}>
        <div className="lh-tablebox">
          <table className="lh-table">
            <thead>
              <tr><th scope="col">Caller</th><th scope="col">Network</th><th scope="col">Started</th><th scope="col">Length</th><th scope="col">Billed</th><th scope="col">Plays</th><th scope="col">Today&apos;s #</th><th scope="col">Ended</th></tr>
            </thead>
            <tbody>
              {list.map((c) => (
                <tr key={c.id} onClick={() => setSel(c.id)} style={{ cursor: "pointer", background: c.id === sel ? "#261150" : undefined }}>
                  <td style={{ fontWeight: 700 }}><button type="button" onClick={() => setSel(c.id)} style={{ background: "none", border: 0, color: "inherit", font: "inherit", padding: 0 }}>{c.phone}</button></td>
                  <td>{c.network}</td>
                  <td>{time(c.startedAt)}</td>
                  <td>{c.live ? <span className="lh-live">Live</span> : dur(c.durationSec)}</td>
                  <td>{c.billedMinutes != null ? `${c.billedMinutes} min` : "—"}</td>
                  <td>{c.plays}{c.wins > 0 && <span className="lh-chip ok" style={{ marginLeft: 6 }}>{c.wins} won</span>}</td>
                  <td>{c.dayCount ?? "—"}</td>
                  <td className="lh-muted">{c.endReason?.replace(/_/g, " ") ?? (c.live ? "" : "caller hung up")}</td>
                </tr>
              ))}
              {!list.length && <tr><td colSpan={8} className="lh-muted" style={{ padding: 28, textAlign: "center" }}>No calls yet.</td></tr>}
            </tbody>
          </table>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {call && (
            <aside className="lh-card" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }} aria-label="Call transcript">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <b>{call.phone}</b>
                <button type="button" className="lh-btn lh-btn-ghost lh-btn-sm" onClick={() => setSel(null)}>Close</button>
              </div>
              <div className="lh-muted" style={{ fontSize: 12 }}>{time(call.startedAt)} · {dur(call.durationSec)} · {call.plays} plays</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 380, overflowY: "auto", fontSize: 13 }}>
                {call.transcript.map((l, i) => (
                  <div key={i} style={{ alignSelf: l.who === "ivr" ? "flex-start" : "flex-end", maxWidth: "88%", padding: "7px 11px", borderRadius: 12, background: l.who === "ivr" ? "#200E48" : "#FF4D1F", lineHeight: 1.4 }}>{l.text}</div>
                ))}
                {!call.transcript.length && <span className="lh-muted">Nothing recorded.</span>}
              </div>
              {canBlock && call.rawPhone && (
                <button type="button" className="lh-btn lh-btn-ghost lh-btn-sm" disabled={busy} onClick={() => post("/api/admin/blacklist", { phone: call.rawPhone, blacklisted: true, reason: "Blocked from call log" }, "Number blocked.")}>Block this number</button>
              )}
            </aside>
          )}

          <section className="lh-card" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }} aria-label="Blocked numbers">
            <b>Blocked numbers <span className="lh-muted" style={{ fontWeight: 600 }}>· {blocked.length}</span></b>
            {canBlock && (
              <form
                style={{ display: "flex", flexDirection: "column", gap: 8 }}
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await post("/api/admin/blacklist", { phone: newBlock, blacklisted: true, reason: reason || undefined }, "Number blocked.")) {
                    setNewBlock("");
                    setReason("");
                  }
                }}
              >
                <input className="adm-in" placeholder="0803 456 4412" value={newBlock} onChange={(e) => setNewBlock(e.target.value)} inputMode="tel" aria-label="Number to block" />
                <input className="adm-in" placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason" />
                <button className="lh-btn lh-btn-sm" disabled={busy || newBlock.replace(/\D/g, "").length < 10}>Block number</button>
              </form>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 320, overflowY: "auto" }}>
              {blocked.map((b) => (
                <div key={b.raw} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 13, borderTop: "1px solid #261150", paddingTop: 8 }}>
                  <div>
                    <b>{b.phone}</b>
                    <div className="lh-muted" style={{ fontSize: 12 }}>{b.reason ?? "Manual"}{b.at ? ` · ${time(b.at)}` : ""}</div>
                  </div>
                  {canBlock && <button type="button" className="lh-btn lh-btn-ghost lh-btn-sm" disabled={busy} onClick={() => post("/api/admin/blacklist", { phone: b.raw, blacklisted: false }, "Number unblocked.")}>Unblock</button>}
                </div>
              ))}
              {!blocked.length && <span className="lh-muted" style={{ fontSize: 13 }}>No blocked numbers.</span>}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
