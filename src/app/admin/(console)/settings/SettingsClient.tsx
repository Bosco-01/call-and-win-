"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { Settings } from "@/lib/settings";

const TABS = [
  { id: "games", label: "Games & odds" },
  { id: "cash", label: "Cash prizes" },
  { id: "credit", label: "Airtime & data" },
  { id: "pool", label: "Daily pool" },
  { id: "lucky", label: "Lucky callers" },
  { id: "banks", label: "Bank menu" },
  { id: "rules", label: "Billing, claims & safety" },
  { id: "prompts", label: "Call script" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const toN = (k: number) => Math.round(k) / 100;
const toK = (n: string | number) => Math.round(Number(n) * 100) || 0;
const NETS = [["MTN", "MTN"], ["AIRTEL", "Airtel"], ["GLO", "Glo"], ["NINE_MOBILE", "9mobile"]] as const;

function Num({ label, value, onChange, step = 1, min = 0, max, suffix, disabled, width = 120 }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; suffix?: string; disabled?: boolean; width?: number }) {
  return (
    <label className="lh-field" style={{ minWidth: 0 }}>
      {label}
      <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <input className="adm-in" type="number" value={Number.isFinite(value) ? value : 0} step={step} min={min} max={max} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} style={{ width }} />
        {suffix && <span className="lh-muted" style={{ fontSize: 13 }}>{suffix}</span>}
      </span>
    </label>
  );
}

function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 10, fontWeight: 700, fontSize: 14 }}>
      <button type="button" className={`lh-toggle${on ? "" : " off"}`} aria-pressed={on} disabled={disabled} onClick={() => onChange(!on)}>
        <span className="sr">{label}</span>
      </button>
      {label}
    </label>
  );
}

function Card({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <section className="lh-card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
      <div>
        <h2 className="lh-d" style={{ fontSize: 18, fontWeight: 900 }}>{title}</h2>
        {hint && <p className="lh-muted" style={{ fontSize: 13, marginTop: 4 }}>{hint}</p>}
      </div>
      {children}
    </section>
  );
}

export function SettingsClient({ initial, defaultPrompts, canEdit }: { initial: Settings; defaultPrompts: Record<string, string>; canEdit: boolean }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("games");
  const [s, setS] = useState<Settings>(initial);
  const [saved, setSaved] = useState<Settings>(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [promptQ, setPromptQ] = useState("");
  const off = !canEdit;

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((p) => ({ ...p, [k]: v }));
  const KEYS_FOR: Record<Tab, (keyof Settings)[]> = {
    games: ["games"],
    cash: ["cashTiers"],
    credit: ["airtimeAmountsKobo", "dataValuesKobo", "dataBundles"],
    pool: ["pool"],
    lucky: ["lucky"],
    banks: ["banks"],
    rules: ["billing", "claimWindowHours", "responsiblePlay", "fraud"],
    prompts: ["prompts"],
  };
  const dirtyKeys = KEYS_FOR[tab].filter((k) => JSON.stringify(s[k]) !== JSON.stringify(saved[k]));

  async function save() {
    setBusy(true);
    setMsg(null);
    for (const key of dirtyKeys) {
      const res = await fetch("/api/admin/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key, value: s[key] }) });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setBusy(false);
        setMsg({ ok: false, text: d.error ?? "Couldn't save." });
        return;
      }
      setSaved((p) => ({ ...p, [key]: s[key] }));
    }
    setBusy(false);
    setMsg({ ok: true, text: "Saved. New plays use these settings from now on — nothing already played changes." });
    router.refresh();
  }

  const games = s.games;
  const tiersWeight = s.cashTiers.reduce((a, t) => a + t.weight, 0);

  return (
    <>
      <div className="lh-head">
        <div>
          <div className="lh-eyebrow">Configuration</div>
          <h1 className="lh-d" style={{ fontSize: 30, fontWeight: 900, marginTop: 6 }}>Game &amp; prize settings</h1>
        </div>
        {canEdit ? (
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            {dirtyKeys.length > 0 && <span className="lh-chip gold">Unsaved changes</span>}
            {dirtyKeys.length > 0 && <button type="button" className="lh-btn lh-btn-ghost lh-btn-sm" onClick={() => setS((p) => ({ ...p, ...Object.fromEntries(dirtyKeys.map((k) => [k, saved[k]])) }))}>Undo</button>}
            <button type="button" className="lh-btn" disabled={busy || !dirtyKeys.length} onClick={save}>{busy ? "Saving…" : "Save changes"}</button>
          </div>
        ) : (
          <span className="lh-chip">View only — operations and super admins can edit</span>
        )}
      </div>
      {msg && <div className={msg.ok ? "okmsg" : "err"} role="status">{msg.text}</div>}

      <div role="tablist" aria-label="Settings sections" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" className="tab" aria-selected={tab === t.id} onClick={() => { setTab(t.id); setMsg(null); }}>{t.label}</button>
        ))}
      </div>

      {tab === "games" && (
        <div className="g3" style={{ gap: 16 }}>
          {(["3", "4", "5"] as const).map((g) => {
            const c = games[g];
            const sum = c.mix.cash + c.mix.airtime + c.mix.data;
            const upd = (patch: Partial<typeof c>) => set("games", { ...games, [g]: { ...c, ...patch } });
            return (
              <Card key={g} title={`Pick ${g}`} hint={`Chance of a win: ${g} in 100 per play.`}>
                <Toggle label={c.enabled ? "On the menu" : "Hidden from the menu"} on={c.enabled} onChange={(v) => upd({ enabled: v })} disabled={off} />
                <div style={{ display: "flex", height: 12, borderRadius: 999, overflow: "hidden", gap: 2 }} aria-hidden>
                  <span style={{ flex: c.mix.cash, background: "#FF2E88" }} />
                  <span style={{ flex: c.mix.airtime, background: "#FFD166" }} />
                  <span style={{ flex: c.mix.data, background: "#5EE6A8" }} />
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 10 }}>
                  {(["cash", "airtime", "data"] as const).map((k) => (
                    <Num key={k} label={k[0].toUpperCase() + k.slice(1)} value={c.mix[k]} suffix="%" width={70} max={100} disabled={off} onChange={(v) => upd({ mix: { ...c.mix, [k]: v } })} />
                  ))}
                </div>
                {sum !== 100 && <div className="err">The mix adds up to {sum}% — it must be 100%.</div>}
                <Num label="Cash amount scale" value={c.cashScale} step={0.05} max={1} width={90} suffix={`× · biggest cash ₦${Math.round(toN(s.pool.maxCashKobo) * c.cashScale).toLocaleString("en-NG")}`} disabled={off} onChange={(v) => upd({ cashScale: v })} />
              </Card>
            );
          })}
        </div>
      )}

      {tab === "cash" && (
        <Card title="Cash prize tiers" hint="When a win is cash, a tier is chosen by weight, then an amount inside it. The game's scale and the daily pool can lower the amount — never the odds.">
          <div className="lh-tablebox">
            <table className="lh-table">
              <thead><tr><th scope="col">Tier</th><th scope="col">From (₦)</th><th scope="col">To (₦)</th><th scope="col">Weight</th><th scope="col">Share of cash wins</th></tr></thead>
              <tbody>
                {s.cashTiers.map((t, i) => {
                  const upd = (patch: Partial<typeof t>) => set("cashTiers", s.cashTiers.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                  return (
                    <tr key={i}>
                      <td><input className="adm-in" value={t.name} disabled={off} onChange={(e) => upd({ name: e.target.value })} style={{ width: 110 }} aria-label="Tier name" /></td>
                      <td><input className="adm-in" type="number" value={toN(t.minKobo)} disabled={off} onChange={(e) => upd({ minKobo: toK(e.target.value) })} style={{ width: 120 }} aria-label={`${t.name} from`} /></td>
                      <td><input className="adm-in" type="number" value={toN(t.maxKobo)} disabled={off} max={100000} onChange={(e) => upd({ maxKobo: toK(e.target.value) })} style={{ width: 120 }} aria-label={`${t.name} to`} /></td>
                      <td><input className="adm-in" type="number" value={t.weight} disabled={off} onChange={(e) => upd({ weight: Number(e.target.value) })} style={{ width: 80 }} aria-label={`${t.name} weight`} /></td>
                      <td className="lh-d" style={{ fontWeight: 800 }}>{tiersWeight ? Math.round((t.weight / tiersWeight) * 100) : 0}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="lh-muted" style={{ fontSize: 12 }}>No cash prize can be more than ₦100,000.</p>
        </Card>
      )}

      {tab === "credit" && (
        <div className="two" style={{ gap: 16 }}>
          <Card title="Airtime prizes" hint="Credited straight to the caller's line during the call. Comma-separated naira amounts.">
            <input className="adm-in" disabled={off} defaultValue={s.airtimeAmountsKobo.map(toN).join(", ")} onBlur={(e) => set("airtimeAmountsKobo", e.target.value.split(",").map((x) => toK(x.trim())).filter((x) => x > 0))} aria-label="Airtime amounts" />
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{s.airtimeAmountsKobo.map((k) => <span key={k} className="lh-chip gold">₦{toN(k).toLocaleString("en-NG")}</span>)}</div>
          </Card>
          <Card title="Data prizes" hint="The bundle the caller gets for each prize value, per network.">
            <div className="lh-tablebox">
              <table className="lh-table">
                <thead><tr><th scope="col">Value</th>{NETS.map(([, l]) => <th key={l} scope="col">{l}</th>)}</tr></thead>
                <tbody>
                  {s.dataValuesKobo.map((v) => (
                    <tr key={v}>
                      <td className="lh-d" style={{ fontWeight: 800 }}>₦{toN(v).toLocaleString("en-NG")}</td>
                      {NETS.map(([n]) => (
                        <td key={n}>
                          <input className="adm-in" disabled={off} value={s.dataBundles[n]?.[String(v)] ?? ""} style={{ width: 130 }} aria-label={`${n} bundle for ${toN(v)} naira`}
                            onChange={(e) => set("dataBundles", { ...s.dataBundles, [n]: { ...s.dataBundles[n], [String(v)]: e.target.value } })} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === "pool" && (
        <Card title="Daily prize pool" hint="When today's payouts reach the budget, prize amounts shrink to what's left. The odds never change, and an empty pool still pays the smallest airtime prize.">
          <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
            <Num label="Daily budget" value={toN(s.pool.dailyBudgetKobo)} suffix="₦" width={160} disabled={off} onChange={(v) => set("pool", { ...s.pool, dailyBudgetKobo: toK(v) })} />
            <Num label="Largest single cash prize" value={toN(s.pool.maxCashKobo)} suffix="₦ (max 100,000)" max={100000} width={140} disabled={off} onChange={(v) => set("pool", { ...s.pool, maxCashKobo: toK(v) })} />
            <Num label="Plus share of today's call revenue" value={s.pool.revenueSharePct} suffix="%" max={100} width={90} disabled={off} onChange={(v) => set("pool", { ...s.pool, revenueSharePct: v })} />
          </div>
        </Card>
      )}

      {tab === "lucky" && (
        <Card title="Lucky callers" hint="Callers are counted on their first keypress, so diallers that hang up straight away don't count. One lucky prize per number per day.">
          <div className="g3" style={{ gap: 12 }}>
            {s.lucky.milestones.map((m, i) => (
              <div key={i} className="lh-card" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
                <Num label="Caller number" value={m} width={100} disabled={off} onChange={(v) => {
                  const ms = s.lucky.milestones.map((x, j) => (j === i ? v : x));
                  const amounts = { ...s.lucky.amountsKobo, [String(v)]: s.lucky.amountsKobo[String(m)] ?? 0 };
                  if (v !== m) delete amounts[String(m)];
                  set("lucky", { ...s.lucky, milestones: ms, amountsKobo: amounts });
                }} />
                <Num label="Airtime prize" value={toN(s.lucky.amountsKobo[String(m)] ?? 0)} suffix="₦" width={100} disabled={off} onChange={(v) => set("lucky", { ...s.lucky, amountsKobo: { ...s.lucky.amountsKobo, [String(m)]: toK(v) } })} />
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "flex-end" }}>
            <Num label="Count resets at" value={s.lucky.resetHour} max={23} width={80} suffix=":00 Lagos time" disabled={off} onChange={(v) => set("lucky", { ...s.lucky, resetHour: v })} />
            <Num label="Minimum call length to qualify" value={s.lucky.minCallSec} width={80} suffix="seconds" disabled={off} onChange={(v) => set("lucky", { ...s.lucky, minCallSec: v })} />
            <Toggle label="One lucky prize per number per day" on={s.lucky.onePerNumberPerDay} disabled={off} onChange={(v) => set("lucky", { ...s.lucky, onePerNumberPerDay: v })} />
          </div>
        </Card>
      )}

      {tab === "banks" && (
        <Card title="Bank menu on the call" hint="Keys 1–3 are the quick banks. Key 4 does nothing. Key 5 is &quot;other bank&quot;: we find the bank from the account number.">
          <div style={{ display: "flex", flexDirection: "column", gap: 10, maxWidth: 560 }}>
            {s.banks.map((b, i) => (
              <div key={i} style={{ display: "grid", gridTemplateColumns: "60px 1fr 140px", gap: 10, alignItems: "end" }}>
                <div className="key" style={{ display: "grid", placeItems: "center", height: 44 }}>{b.key}</div>
                <label className="lh-field">Bank name<input className="adm-in" value={b.name} disabled={off} onChange={(e) => set("banks", s.banks.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} /></label>
                <label className="lh-field">Bank code<input className="adm-in" value={b.code} disabled={off} onChange={(e) => set("banks", s.banks.map((x, j) => (j === i ? { ...x, code: e.target.value } : x)))} /></label>
              </div>
            ))}
            <div style={{ display: "grid", gridTemplateColumns: "60px 1fr", gap: 10, alignItems: "center", opacity: 0.6 }}>
              <div className="key" style={{ display: "grid", placeItems: "center", height: 44 }}>4</div><span>Does nothing (reserved)</span>
              <div className="key" style={{ display: "grid", placeItems: "center", height: 44 }}>5</div><span>Other bank — found from the account number</span>
            </div>
          </div>
        </Card>
      )}

      {tab === "rules" && (
        <div className="two" style={{ gap: 16 }}>
          <Card title="Billing & claims">
            <Num label="Per-minute call rate (shown in the welcome message)" value={toN(s.billing.rateKobo)} suffix="₦ — 0 says “the standard rate”" step={0.5} width={110} disabled={off} onChange={(v) => set("billing", { rateKobo: toK(v) })} />
            <Num label="Time to claim a prize" value={s.claimWindowHours} suffix="hours" min={1} max={168} width={90} disabled={off} onChange={(v) => set("claimWindowHours", v)} />
          </Card>
          <Card title="Safety">
            <Toggle label="Remind callers to play responsibly during long calls" on={s.responsiblePlay.reminders} disabled={off} onChange={(v) => set("responsiblePlay", { ...s.responsiblePlay, reminders: v })} />
            <Num label="Remind every" value={s.responsiblePlay.everyMinutes} suffix="minutes" width={90} disabled={off || !s.responsiblePlay.reminders} onChange={(v) => set("responsiblePlay", { ...s.responsiblePlay, everyMinutes: v })} />
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
              <Num label="Flag a number after" value={s.fraud.burstCalls} suffix="calls" width={80} disabled={off} onChange={(v) => set("fraud", { ...s.fraud, burstCalls: v })} />
              <Num label="within" value={s.fraud.burstMinutes} suffix="minutes" width={80} disabled={off} onChange={(v) => set("fraud", { ...s.fraud, burstMinutes: v })} />
            </div>
            <Num label="Flag an account used by" value={s.fraud.sharedAccountPhones} suffix="or more numbers" width={80} disabled={off} onChange={(v) => set("fraud", { ...s.fraud, sharedAccountPhones: v })} />
          </Card>
        </div>
      )}

      {tab === "prompts" && (
        <Card title="Call script" hint={<>What the IVR says. Words in curly brackets like <code>{"{amount}"}</code> are filled in during the call — keep them. Changes are used on the next call.</>}>
          <input className="adm-in" placeholder="Search the script" value={promptQ} onChange={(e) => setPromptQ(e.target.value)} style={{ maxWidth: 320 }} aria-label="Search the script" />
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {Object.keys(defaultPrompts)
              .filter((k) => !promptQ || (k + (s.prompts[k] ?? "")).toLowerCase().includes(promptQ.toLowerCase()))
              .map((k) => {
                const v = s.prompts[k] ?? defaultPrompts[k];
                const changed = v !== defaultPrompts[k];
                const missing = (defaultPrompts[k].match(/\{\w+\}/g) ?? []).filter((x) => !v.includes(x));
                return (
                  <div key={k} style={{ display: "grid", gridTemplateColumns: "64px 1fr", gap: 12, alignItems: "start" }}>
                    <span className="lh-chip" style={{ justifySelf: "start" }}>{k}</span>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <textarea className="adm-in" rows={Math.min(5, Math.ceil(v.length / 90))} value={v} disabled={off} style={{ padding: 10, lineHeight: 1.45, resize: "vertical" }} aria-label={`Prompt ${k}`}
                        onChange={(e) => set("prompts", { ...s.prompts, [k]: e.target.value })} />
                      <div style={{ display: "flex", gap: 10, fontSize: 12 }}>
                        {missing.length > 0 && <span style={{ color: "#FF9B9B" }}>Missing {missing.join(", ")}</span>}
                        {changed && !off && <button type="button" onClick={() => set("prompts", { ...s.prompts, [k]: defaultPrompts[k] })} style={{ background: "none", border: 0, color: "#FFD166", padding: 0, fontWeight: 700 }}>Reset to default</button>}
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        </Card>
      )}
    </>
  );
}
