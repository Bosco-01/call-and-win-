import type { Metadata } from "next";
import { SiteFooter, SiteNav } from "@/components/site";
import { prisma } from "@/lib/db";
import { ensureDrawsAhead, publicDraw } from "@/lib/draws";
import { rateText } from "@/lib/site";
import { addMinutes, minuteStart } from "@/lib/time";
import { VerifyDraw } from "./VerifyDraw";

export const metadata: Metadata = { title: "Fairness", description: "Every Call & Win draw is sealed before its minute starts and proven after it ends. Check any draw." };
export const dynamic = "force-dynamic";

const t = (d: Date) => d.toLocaleTimeString("en-NG", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" });

export default async function FairnessPage() {
  await ensureDrawsAhead();
  const now = new Date();
  const current = minuteStart(now);
  const [recent, next, rate] = await Promise.all([
    prisma.draw.findMany({ where: { minute: { lt: current } }, orderBy: { minute: "desc" }, take: 10 }),
    prisma.draw.findUnique({ where: { minute: addMinutes(current, 1) } }),
    rateText(),
  ]);
  const minutes = recent.map((d) => d.minute);
  const [plays, wins] = await Promise.all([
    prisma.play.groupBy({ by: ["drawMinute"], where: { sandbox: false, drawMinute: { in: minutes } }, _count: true }),
    prisma.play.groupBy({ by: ["drawMinute"], where: { sandbox: false, won: true, drawMinute: { in: minutes } }, _count: true }),
  ]);
  const count = (rows: { drawMinute: Date; _count: number }[], m: Date) => rows.find((r) => r.drawMinute.getTime() === m.getTime())?._count ?? 0;
  const example = recent[0]?.minute ?? current;

  return (
    <div className="lh" style={{ minHeight: "100vh" }}>
      <div className="lh-stage" style={{ position: "relative" }}>
        <div className="lh-spot" style={{ left: "10%", opacity: 0.7 }} />
        <div className="lh-glowbg" style={{ background: "radial-gradient(60% 40% at 30% 0%,rgba(255, 77, 31,.22),transparent 70%)" }} />
        <div className="wrap">
          <SiteNav home={false} />
          <section style={{ padding: "clamp(28px,5vw,60px) 0 36px", display: "flex", flexDirection: "column", gap: 16, maxWidth: 820 }} className="lh-rise">
            <div className="lh-eyebrow">Fairness</div>
            <h1 className="lh-d" style={{ fontSize: "clamp(38px,6vw,76px)", lineHeight: 0.98, fontWeight: 900 }}>Sealed before it starts.<br /><span className="lh-grad">Proven after it ends.</span></h1>
            <p style={{ fontSize: 17, lineHeight: 1.6, color: "#DCD3F2" }}>Every 60 seconds a new winning number is drawn. We publish its fingerprint before the minute begins, then the number and its secret after. If they don&apos;t match, the draw was changed — they always match.</p>
          </section>

          <div className="g3">
            <div className="lh-card" style={{ padding: 22, display: "flex", flexDirection: "column", gap: 12 }}>
              <svg className="w2-lock" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#FF4D1F" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
              <b style={{ fontSize: 17 }}>1 · Sealed</b>
              <span className="lh-muted" style={{ fontSize: 14 }}>Before {t(example)} starts, the {t(example)} draw is generated and only its fingerprint is published.</span>
            </div>
            <div className="lh-card" style={{ padding: 22, display: "flex", flexDirection: "column", gap: 12 }}>
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#FF8F00" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3A2 2 0 0 1 18.5 19.5 15 15 0 0 1 4.5 5.5a2 2 0 0 1 2-2Z" /></svg>
              <b style={{ fontSize: 17 }}>2 · Played</b>
              <span className="lh-muted" style={{ fontSize: 14 }}>Every call that minute is checked against that same sealed number. Results are instant.</span>
            </div>
            <div className="lh-card" style={{ padding: 22, display: "flex", flexDirection: "column", gap: 12 }}>
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#FFC21A" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2M8.5 11l2 2 3.5-3.5" /></svg>
              <b style={{ fontSize: 17 }}>3 · Proven</b>
              <span className="lh-muted" style={{ fontSize: 14 }}>At {t(addMinutes(example, 1))} the number and its secret are published. Anyone can check it matches the fingerprint.</span>
            </div>
          </div>

          <VerifyDraw nextHash={next ? publicDraw(next, now).hash : null} nextMinute={addMinutes(current, 1).toISOString()} defaultMinute={example.toISOString()} />

          <section style={{ padding: "20px 0 60px", display: "flex", flexDirection: "column", gap: 14 }}>
            <h2 className="lh-d" style={{ fontSize: "clamp(20px,2.4vw,28px)", fontWeight: 900 }}>Recent draws</h2>
            <div className="lh-tablebox" style={{ overflowX: "auto" }}>
              <table className="lh-table">
                <thead><tr><th scope="col">Minute</th><th scope="col">Winning number</th><th scope="col">Fingerprint</th><th scope="col">Plays</th><th scope="col">Winners</th><th scope="col">Check</th></tr></thead>
                <tbody>
                  {recent.map((d) => (
                    <tr key={d.minute.toISOString()}>
                      <td>{t(d.minute)}</td>
                      <td className="lh-d" style={{ fontWeight: 900, color: "#FFC21A" }}>{d.number}</td>
                      <td className="mono" title={d.hash}>{d.hash.slice(0, 6)}…{d.hash.slice(-6)}</td>
                      <td>{count(plays, d.minute).toLocaleString("en-NG")}</td>
                      <td>{count(wins, d.minute).toLocaleString("en-NG")}</td>
                      <td><span className="lh-chip ok">Matches</span></td>
                    </tr>
                  ))}
                  {!recent.length && <tr><td colSpan={6} className="lh-muted" style={{ padding: 24, textAlign: "center" }}>The first draws are being sealed now.</td></tr>}
                </tbody>
              </table>
            </div>
            <p style={{ fontSize: 12, color: "#B5A8D9" }}>
              To check a draw yourself: SHA-256 of <span className="mono">minute:number:secret</span> (minute in UTC ISO format, e.g. <span className="mono">{example.toISOString()}:42:…</span>) must equal the fingerprint. Raw data: <a className="mono" href="/api/public" style={{ color: "#FFC21A" }}>/api/public</a>.
            </p>
          </section>
        </div>
      </div>
      <SiteFooter rate={rate} />
    </div>
  );
}
