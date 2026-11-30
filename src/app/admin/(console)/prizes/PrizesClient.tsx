"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

export type PrizeRow = {
  id: string;
  ref: string;
  phone: string;
  type: "CASH" | "AIRTIME" | "DATA";
  amountKobo: number;
  dataBundle: string | null;
  source: string;
  game: string;
  status: "UNCLAIMED" | "PROCESSING" | "PAID" | "CREDITED" | "FAILED" | "EXPIRED";
  wonAt: string;
  expiresAt: string;
  account: string | null;
  accountName: string | null;
  lastError: string | null;
  attempts: number;
  nextRetryAt: string | null;
  claimedVia: string | null;
  timeline: { at: string; kind: string; ok: boolean; error: string | null }[];
};

const naira = (k: number) => "₦" + Math.round(k / 100).toLocaleString("en-NG");
const time = (iso: string) => new Date(iso).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" });
const left = (iso: string) => {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "—";
  const h = Math.floor(ms / 3_600_000);
  return `${h} h ${Math.floor((ms % 3_600_000) / 60_000)} m`;
};
const CHIP: Record<PrizeRow["status"], string> = { PAID: "ok", CREDITED: "ok", UNCLAIMED: "gold", PROCESSING: "gold", FAILED: "bad", EXPIRED: "" };
const TABS = ["ALL", "UNCLAIMED", "FAILED", "PAID", "CREDITED", "EXPIRED"] as const;
const prizeLabel = (p: PrizeRow) => (p.type === "DATA" ? `${p.dataBundle ?? "Data"}` : `${naira(p.amountKobo)}${p.type === "AIRTIME" ? " airtime" : ""}`);

export function PrizesClient({ rows, canAct, sandbox }: { rows: PrizeRow[]; canAct: boolean; sandbox: boolean }) {
  const router = useRouter();
  const [tab, setTab] = useState<(typeof TABS)[number]>("ALL");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(rows.find((r) => r.status === "FAILED")?.id ?? rows[0]?.id ?? null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [note, setNote] = useState("");

  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return rows.filter((r) => (tab === "ALL" || r.status === tab) && (!n || [r.ref, r.phone, r.account ?? "", r.accountName ?? ""].join(" ").toLowerCase().includes(n)));
  }, [rows, tab, q]);
  const p = rows.find((r) => r.id === sel) ?? null;

  const act = async (action: "retry" | "mark_paid") => {
    if (!p) return;
    setBusy(true);
    setMsg(null);
    const res = await fetch(`/api/admin/prizes/${p.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, note: note || undefined }) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    setMsg(res.ok ? { ok: true, text: action === "retry" ? "Paid on retry." : "Marked as paid." } : { ok: false, text: data.error ?? "That didn't work." });
    if (res.ok) {
      setNote("");
      router.refresh();
    }
  };

  const exportCsv = () => {
    const head = ["ref", "phone", "type", "amount_naira", "bundle", "status", "won_at", "expires_at", "account", "account_name", "game"];
    const lines = list.map((r) => [r.ref, r.phone, r.type, r.amountKobo / 100, r.dataBundle ?? "", r.status, r.wonAt, r.expiresAt, r.account ?? "", r.accountName ?? "", r.game].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","));
    const blob = new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `callandwin-prizes-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  return (
    <>
      <div className="lh-head">
        <div>
          <div className="lh-eyebrow">Finance</div>
          <h1 className="lh-d" style={{ fontSize: 30, fontWeight: 900, marginTop: 6 }}>Prizes &amp; payouts</h1>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <label>
            <span className="sr">Search</span>
            <input className="adm-in" style={{ width: 260, borderRadius: 999 }} placeholder="Search number, reference or account" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <Link href={sandbox ? "/admin/prizes" : "/admin/prizes?sandbox=1"} className="lh-btn lh-btn-ghost lh-btn-sm">{sandbox ? "Show live prizes" : "Show sandbox prizes"}</Link>
          <button className="lh-btn lh-btn-sm" type="button" onClick={exportCsv}>Export CSV</button>
        </div>
      </div>
      {sandbox && <div className="lh-chip gold" style={{ alignSelf: "flex-start" }}>Sandbox prizes from the call simulator — no money moved</div>}

      <div role="tablist" aria-label="Prize status" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" className="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {t === "ALL" ? "All" : t.charAt(0) + t.slice(1).toLowerCase()} <span style={{ opacity: 0.7 }}>{t === "ALL" ? rows.length : rows.filter((r) => r.status === t).length}</span>
          </button>
        ))}
      </div>

      <div className="two" style={{ gridTemplateColumns: "minmax(0,1fr) 330px", gap: 16 }}>
        <div className="lh-tablebox">
          <table className="lh-table">
            <thead>
              <tr><th scope="col">Reference</th><th scope="col">Caller</th><th scope="col">Prize</th><th scope="col">Game</th><th scope="col">Won</th><th scope="col">Time left</th><th scope="col">Status</th><th scope="col">Paid to</th></tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id} onClick={() => setSel(r.id)} style={{ cursor: "pointer", background: r.id === sel ? "#2A1238" : undefined }}>
                  <td style={{ fontWeight: 700 }}><button type="button" onClick={() => setSel(r.id)} style={{ background: "none", border: 0, color: "inherit", font: "inherit", fontWeight: 700, padding: 0 }}>{r.ref}</button></td>
                  <td>{r.phone}</td>
                  <td className="lh-d" style={{ fontWeight: 800 }}>{prizeLabel(r)}</td>
                  <td>{r.game}</td>
                  <td>{time(r.wonAt)}</td>
                  <td>{["UNCLAIMED", "FAILED"].includes(r.status) ? left(r.expiresAt) : "—"}</td>
                  <td><span className={`lh-chip ${CHIP[r.status]}`}>{r.status.charAt(0) + r.status.slice(1).toLowerCase()}</span></td>
                  <td className="lh-muted">{r.account ?? (r.type === "CASH" ? "—" : "Caller's line")}</td>
                </tr>
              ))}
              {!list.length && (
                <tr><td colSpan={8} className="lh-muted" style={{ padding: 28, textAlign: "center" }}>No prizes here yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {p && (
          <aside className="lh-card" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 14, alignSelf: "start" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <b>{p.ref}</b>
              <span className={`lh-chip ${CHIP[p.status]}`}>{p.status.charAt(0) + p.status.slice(1).toLowerCase()}</span>
            </div>
            <div className="lh-d" style={{ fontSize: 30, fontWeight: 900 }}><span className="lh-grad">{prizeLabel(p)}</span></div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}><span className="lh-muted">Caller</span><b>{p.phone}</b></div>
              <div style={{ display: "flex", justifyContent: "space-between" }}><span className="lh-muted">Won on</span><b>{p.game}</b></div>
              {p.account && <div style={{ display: "flex", justifyContent: "space-between" }}><span className="lh-muted">Account</span><b>{p.account}</b></div>}
              {p.accountName && <div style={{ display: "flex", justifyContent: "space-between" }}><span className="lh-muted">Name check</span><b style={{ color: "#5EE6A8" }}>{p.accountName} ✓</b></div>}
              {["UNCLAIMED", "FAILED"].includes(p.status) && <div style={{ display: "flex", justifyContent: "space-between" }}><span className="lh-muted">Expires</span><b style={{ color: "#FFD166" }}>in {left(p.expiresAt)}</b></div>}
              {p.claimedVia && <div style={{ display: "flex", justifyContent: "space-between" }}><span className="lh-muted">Claimed via</span><b>{p.claimedVia.toLowerCase()}</b></div>}
            </div>
            <div style={{ borderTop: "1px solid #2A1238", paddingTop: 12, display: "flex", flexDirection: "column", gap: 10, fontSize: 12 }}>
              <div style={{ display: "flex", gap: 10 }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: "#5EE6A8", marginTop: 4, flex: "0 0 auto" }} /><span><b>{time(p.wonAt)}</b> · Won</span></div>
              {p.timeline.map((t, i) => (
                <div key={i} style={{ display: "flex", gap: 10 }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: t.ok ? "#5EE6A8" : "#FF6B6B", marginTop: 4, flex: "0 0 auto" }} />
                  <span><b>{time(t.at)}</b> · {t.kind} {t.ok ? "succeeded" : `failed — ${t.error ?? "error"}`}</span>
                </div>
              ))}
              {p.nextRetryAt && <div style={{ display: "flex", gap: 10 }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: "#FFD166", marginTop: 4, flex: "0 0 auto" }} /><span><b>{time(p.nextRetryAt)}</b> · Auto-retry {p.attempts + 1} of 5</span></div>}
            </div>
            {canAct && p.status === "FAILED" && (
              <button className="lh-btn lh-btn-block" type="button" disabled={busy} onClick={() => act("retry")}>{busy ? "Working…" : "Retry payout now"}</button>
            )}
            {canAct && ["FAILED", "UNCLAIMED"].includes(p.status) && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <label className="lh-field">
                  Paid another way? Add a note
                  <input className="adm-in" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Sent manually from GTBank, ref 123" />
                </label>
                <button className="lh-btn lh-btn-ghost lh-btn-block" type="button" disabled={busy || note.trim().length < 5} onClick={() => act("mark_paid")}>Mark as paid</button>
              </div>
            )}
            {msg && <div className={msg.ok ? "okmsg" : "err"} role="status">{msg.text}</div>}
            <div className="lh-muted" style={{ fontSize: 11 }}>{canAct ? "Every action is written to the audit log." : "Only finance and super admins can act on payouts."}</div>
          </aside>
        )}
      </div>
    </>
  );
}
