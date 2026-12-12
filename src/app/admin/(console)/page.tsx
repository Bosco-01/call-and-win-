import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { ensureDrawsAhead } from "@/lib/draws";
import { budgetLeftKobo } from "@/lib/game";
import { maskPhone, NETWORK_LABEL } from "@/lib/phone";
import { getSettings, naira } from "@/lib/settings";
import { lagosDay, lagosDayStart, minuteStart } from "@/lib/time";

export const metadata: Metadata = { title: "Admin · Overview" };
export const dynamic = "force-dynamic";

export default async function Overview() {
  await ensureDrawsAhead();
  const s = await getSettings();
  const dayStart = lagosDayStart(new Date(), s.lucky.resetHour);
  const live = { provider: { not: "simulator" } };
  const now = new Date();
  const [calls, minutes, paidAgg, unclaimedAgg, failed, expiringSoon, flags, byNet, counter, draw, budget] = await Promise.all([
    prisma.call.findMany({ where: { ...live, startedAt: { gte: dayStart } }, select: { startedAt: true } }),
    prisma.call.aggregate({ where: { ...live, startedAt: { gte: dayStart } }, _sum: { billedMinutes: true }, _avg: { durationSec: true } }),
    prisma.prize.aggregate({ where: { sandbox: false, status: { in: ["PAID", "CREDITED"] }, settledAt: { gte: dayStart } }, _sum: { amountKobo: true }, _count: true }),
    prisma.prize.aggregate({ where: { sandbox: false, status: { in: ["UNCLAIMED", "FAILED"] }, expiresAt: { gt: now } }, _sum: { amountKobo: true }, _count: true }),
    prisma.prize.findMany({ where: { sandbox: false, status: "FAILED", expiresAt: { gt: now } }, orderBy: { wonAt: "desc" }, take: 3 }),
    prisma.prize.aggregate({ where: { sandbox: false, status: { in: ["UNCLAIMED", "FAILED"] }, expiresAt: { gt: now, lte: new Date(now.getTime() + 3_600_000) } }, _sum: { amountKobo: true }, _count: true }),
    prisma.fraudFlag.findMany({ where: { status: "open" }, orderBy: { createdAt: "desc" }, take: 3 }),
    prisma.call.groupBy({ by: ["network"], where: { ...live, startedAt: { gte: dayStart } }, _count: { _all: true } }),
    prisma.dayCounter.findUnique({ where: { day: lagosDay(now, s.lucky.resetHour) } }),
    prisma.draw.findUnique({ where: { minute: minuteStart(now) } }),
    budgetLeftKobo(),
  ]);
  const drawStats = draw
    ? await Promise.all([prisma.play.count({ where: { drawMinute: draw.minute, sandbox: false } }), prisma.play.count({ where: { drawMinute: draw.minute, sandbox: false, won: true } })])
    : [0, 0];

  const hours = Array.from({ length: 24 }, () => 0);
  for (const c of calls) hours[Number(c.startedAt.toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Africa/Lagos" })) % 24]++;
  const nowHour = Number(now.toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Africa/Lagos" })) % 24;
  const shown = hours.slice(0, nowHour + 1);
  const peak = Math.max(1, ...shown);
  const count = counter?.count ?? 0;
  const nextMilestone = s.lucky.milestones.find((m) => m > count);
  const billed = minutes._sum.billedMinutes ?? 0;
  const totalNet = byNet.reduce((n, b) => n + b._count._all, 0) || 1;
  const avg = Math.round(minutes._avg.durationSec ?? 0);

  return (
    <>
      <div className="lh-head">
        <div>
          <div className="lh-eyebrow">{now.toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Lagos" })}</div>
          <h1 className="lh-d" style={{ fontSize: 30, fontWeight: 900, marginTop: 6 }}>Live overview</h1>
        </div>
        <span className="lh-live">Live</span>
      </div>

      <div className="lh-kpis">
        <div className="lh-kpi"><small>Calls today</small><b>{calls.length.toLocaleString()}</b><small>{count.toLocaleString()} counted for lucky callers</small></div>
        <div className="lh-kpi"><small>Billed minutes</small><b>{billed.toLocaleString()}</b><small>avg call {Math.floor(avg / 60)}m {avg % 60}s</small></div>
        <div className="lh-kpi"><small>Billed revenue</small><b>{s.billing.rateKobo ? naira(billed * s.billing.rateKobo) : "₦—"}</b><small>{s.billing.rateKobo ? `at ${naira(s.billing.rateKobo)}/min` : "set the rate in settings"}</small></div>
        <div className="lh-kpi"><small>Prizes paid today</small><b>{naira(paidAgg._sum.amountKobo ?? 0)}</b><small>{paidAgg._count} prizes</small></div>
        <div className="lh-kpi"><small>Unclaimed (12 h)</small><b style={{ color: "#FFC21A" }}>{naira(unclaimedAgg._sum.amountKobo ?? 0)}</b><small>{unclaimedAgg._count} prizes waiting</small></div>
      </div>

      <div className="two" style={{ gridTemplateColumns: "minmax(0,1.6fr) minmax(0,1fr)", gap: 16 }}>
        <section className="lh-card" style={{ padding: "18px 20px", display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
            <h2 style={{ fontSize: 15, fontWeight: 800 }}>Calls per hour</h2>
            <span className="lh-muted" style={{ fontSize: 12 }}>Hover a bar for the number</span>
          </div>
          <div className="bars" role="img" aria-label={`Calls per hour today, ${calls.length} in total so far`}>
            {shown.map((n, h) => (
              <div key={h} className={`bar ${h === nowHour ? "now" : ""}`} title={`${h}:00 · ${n} calls`} style={{ height: `${(n / peak) * 100}%`, animationDelay: `${h * 0.02}s` }} />
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#B5A8D9" }}>
            <span>12 AM</span>
            <span>Now</span>
          </div>
        </section>

        <section className="lh-card" style={{ padding: "18px 20px", display: "flex", flexDirection: "column", gap: 14, background: "linear-gradient(160deg,#261150,#1A0B3A)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ fontSize: 15, fontWeight: 800 }}>This minute&apos;s draw</h2>
            <span className="lh-live">Sealed</span>
          </div>
          <div>
            <div className="lh-muted" style={{ fontSize: 12 }}>Fingerprint (public)</div>
            <div className="mono" style={{ fontSize: 13, wordBreak: "break-all" }}>{draw ? `${draw.hash.slice(0, 16)}…${draw.hash.slice(-6)}` : "—"}</div>
            <div className="lh-muted" style={{ fontSize: 12, marginTop: 6 }}>{drawStats[0]} plays · {drawStats[1]} winners so far</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
              <span style={{ color: "#FFC21A", fontWeight: 800 }}>LUCKY CALLER{nextMilestone ? ` · ${nextMilestone}TH` : ""}</span>
              <span className="lh-d" style={{ fontWeight: 800 }}>{nextMilestone ? `${count} / ${nextMilestone}` : `${count} · all milestones hit`}</span>
            </div>
            <div style={{ height: 8, borderRadius: 8, background: "#110726", overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${nextMilestone ? Math.min(100, (count / nextMilestone) * 100) : 100}%`, background: "linear-gradient(90deg,#FF4D1F,#FFC21A)", borderRadius: 8 }} />
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
              <span className="lh-muted">Prize pool left today</span>
              <b>{naira(Math.max(0, budget))} of {naira(s.pool.dailyBudgetKobo)}</b>
            </div>
            <div style={{ height: 8, borderRadius: 8, background: "#110726", overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${Math.max(0, Math.min(100, (budget / Math.max(1, s.pool.dailyBudgetKobo)) * 100))}%`, background: "#FF8F00", borderRadius: 8 }} />
            </div>
          </div>
        </section>
      </div>

      <div className="two" style={{ gridTemplateColumns: "minmax(0,1.6fr) minmax(0,1fr)", gap: 16 }}>
        <section className="lh-card" style={{ padding: "18px 20px", display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ fontSize: 15, fontWeight: 800 }}>Needs attention</h2>
            <Link href="/admin/prizes" style={{ fontSize: 13, color: "#FFC21A", fontWeight: 700 }}>Open prizes →</Link>
          </div>
          {failed.map((p) => (
            <div key={p.id} style={{ display: "flex", gap: 12, alignItems: "center", padding: "8px 0", borderBottom: "1px solid #261150" }}>
              <span className="lh-chip bad">Payout failed</span>
              <span style={{ flex: 1, fontSize: 13 }}>{naira(p.amountKobo)} {p.type.toLowerCase()} to {maskPhone(p.phone)} — {p.lastError ?? "error"}</span>
            </div>
          ))}
          {expiringSoon._count > 0 && (
            <div style={{ display: "flex", gap: 12, alignItems: "center", padding: "8px 0", borderBottom: "1px solid #261150" }}>
              <span className="lh-chip gold">Expiring</span>
              <span style={{ flex: 1, fontSize: 13 }}>{expiringSoon._count} prizes ({naira(expiringSoon._sum.amountKobo ?? 0)}) expire in the next hour</span>
            </div>
          )}
          {flags.map((f) => (
            <div key={f.id} style={{ display: "flex", gap: 12, alignItems: "center", padding: "8px 0", borderBottom: "1px solid #261150" }}>
              <span className="lh-chip mag">Fraud flag</span>
              <span style={{ flex: 1, fontSize: 13 }}>{f.subject.startsWith("+234") ? maskPhone(f.subject) : f.subject} — {f.details}</span>
              <Link href="/admin/calls" className="lh-btn lh-btn-ghost lh-btn-sm">Review</Link>
            </div>
          ))}
          {!failed.length && !expiringSoon._count && !flags.length && <p className="lh-muted" style={{ fontSize: 14 }}>All clear — nothing needs you right now.</p>}
        </section>

        <section className="lh-card" style={{ padding: "18px 20px", display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 style={{ fontSize: 15, fontWeight: 800 }}>Calls by network</h2>
          {(["MTN", "AIRTEL", "GLO", "NINE_MOBILE", "UNKNOWN"] as const).map((net) => {
            const n = byNet.find((b) => b.network === net)?._count._all ?? 0;
            if (net === "UNKNOWN" && !n) return null;
            return (
              <div key={net} style={{ display: "flex", flexDirection: "column", gap: 5, fontSize: 13 }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>{NETWORK_LABEL[net]}</span>
                  <b>{n.toLocaleString()}</b>
                </div>
                <div style={{ height: 8, borderRadius: 4, background: "#261150" }}>
                  <div title={`${NETWORK_LABEL[net]} · ${n} calls · ${Math.round((n / totalNet) * 100)}%`} style={{ height: "100%", width: `${(n / totalNet) * 100}%`, borderRadius: 4, background: "#FF4D1F" }} />
                </div>
              </div>
            );
          })}
        </section>
      </div>
    </>
  );
}
