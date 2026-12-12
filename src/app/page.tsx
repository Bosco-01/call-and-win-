import Link from "next/link";
import { ContactForm } from "@/components/ContactForm";
import { CallButton, SiteFooter, SiteNav } from "@/components/site";
import { Bulbs, FlipCounter, Spots } from "@/components/stage";
import { prisma } from "@/lib/db";
import { maskPhone } from "@/lib/phone";
import { naira, getSettings } from "@/lib/settings";
import { rateText, siteInfo } from "@/lib/site";
import { lagosDay } from "@/lib/time";

export const dynamic = "force-dynamic";

const ord = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;

async function liveData() {
  const s = await getSettings();
  try {
    const [counter, winners] = await Promise.all([
      prisma.dayCounter.findUnique({ where: { day: lagosDay(new Date(), s.lucky.resetHour) } }),
      prisma.prize.findMany({ where: { sandbox: false, wonAt: { gte: new Date(Date.now() - 24 * 3_600_000) } }, orderBy: { wonAt: "desc" }, take: 12 }),
    ]);
    return { s, count: counter?.count ?? 0, winners };
  } catch {
    return { s, count: 0, winners: [] };
  }
}

export default async function Home() {
  const [{ s, count, winners }, rate] = await Promise.all([liveData(), rateText()]);
  const info = siteInfo();
  const ms = s.lucky.milestones;
  const msText = ms.length ? `${ms.slice(0, -1).map(ord).join(", ")}${ms.length > 1 ? " and " : ""}${ord(ms[ms.length - 1])}` : "";
  const ticker = winners.length >= 4
    ? winners.map((w) => (
        <span key={w.id}>
          {maskPhone(w.phone)} {w.source === "LUCKY" ? <>was the <b style={{ color: "#FF4D1F" }}>{ord(w.luckyMilestone ?? 0)} caller</b></> : <>won <b style={{ color: "#FFC21A" }}>{w.type === "DATA" ? w.dataBundle?.split(" · ")[0] ?? "data" : `${naira(w.amountKobo)}${w.type === "AIRTIME" ? " airtime" : ""}`}</b></>}
        </span>
      ))
    : [
        <span key="a">A new draw <b style={{ color: "#FFC21A" }}>every 60 seconds</b></span>,
        <span key="b">Cash up to <b style={{ color: "#FFC21A" }}>₦100,000</b></span>,
        <span key="c">Airtime &amp; data <b style={{ color: "#FFC21A" }}>straight to your line</b></span>,
        <span key="d">The {msText} callers win <b style={{ color: "#FF4D1F" }}>bonus airtime</b></span>,
        <span key="e">Works on <b style={{ color: "#FFC21A" }}>any phone, any network</b></span>,
      ];
  const enabled = (["3", "4", "5"] as const).filter((g) => s.games[g].enabled);
  const GAME = {
    "3": { color: "#FF4D1F", chip: "mag", title: "Biggest prizes", body: `3 numbers · 3 in 100 chance each draw · mostly cash, up to ${naira(Math.round(s.pool.maxCashKobo * s.games["3"].cashScale))}.` },
    "4": { color: "#FF8F00", chip: "", title: "Balanced", body: "4 numbers · 4 in 100 chance · cash, airtime and data." },
    "5": { color: "#FFC21A", chip: "gold", title: "Most chances", body: "5 numbers · 5 in 100 chance · mostly airtime and data." },
  };

  return (
    <div className="lh" style={{ minHeight: "100vh" }}>
      <section className="lh-stage" style={{ position: "relative" }} id="top">
        <Spots />
        <div className="wrap">
          <SiteNav />
          <div className="w-hero">
            <div style={{ display: "flex", flexDirection: "column", gap: 22 }} className="lh-rise">
              <div className="lh-eyebrow">On air · 24/7 · any network</div>
              <h1 className="lh-d w-h1">Every call<br />could be<br /><span className="lh-grad">the one.</span></h1>
              <p style={{ fontSize: 18, lineHeight: 1.6, color: "#DCD3F2", maxWidth: 520 }}>
                Dial, pick your lucky numbers on the keypad and hear your result before you hang up. Cash up to ₦100,000, airtime and data — no app, no data, no sign-up.
              </p>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                <CallButton />
                <a href="#how" className="lh-btn lh-btn-ghost" style={{ minHeight: 58 }}>How it works</a>
              </div>
              <div style={{ fontSize: 13, color: "#B5A8D9" }}>Calls cost {rate} on every network · 18+ only · play responsibly</div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 18, alignItems: "center" }}>
              <div className="lh-tilt" style={{ width: "100%", maxWidth: 400, borderRadius: 28, padding: 20, background: "#1A0B3A", border: "1px solid #3B2366", display: "flex", flexDirection: "column", gap: 14, boxShadow: "0 40px 80px -40px rgba(255, 77, 31,.6)" }}>
                <Bulbs />
                <div className="lh-eyebrow" style={{ textAlign: "center" }}>Today&apos;s caller</div>
                <FlipCounter to={Math.min(999, Math.max(count, 3))} />
                <div style={{ textAlign: "center", fontSize: 13, color: "#DCD3F2" }}>The {msText} callers every day win bonus airtime.</div>
                <Bulbs />
              </div>
            </div>
          </div>
        </div>
      </section>

      <div style={{ borderTop: "1px solid #261150", borderBottom: "1px solid #261150", background: "#160834", padding: "14px 0", overflow: "hidden" }} aria-label={winners.length >= 4 ? "Recent winners" : "Highlights"}>
        <div className="lh-ticker" style={{ fontSize: 14, color: "#DCD3F2" }}>
          {ticker}
          <span aria-hidden="true" style={{ display: "contents" }}>{ticker}</span>
        </div>
      </div>

      <div className="wrap">
        <section id="how" className="w-sec">
          <div><div className="lh-eyebrow">How to play</div><h2 className="lh-d w-h2" style={{ marginTop: 10 }}>Four steps. One call.</h2></div>
          <div className="g4">
            {[
              ["#FF4D1F", "Dial the number", `Call ${info.dial} from any phone — even a basic one — on any network.`],
              ["#FF5A5A", "Choose a game", "Press 1 for Pick 3, 2 for Pick 4 or 3 for Pick 5."],
              ["#FF8F00", "Enter your numbers", "From 1 to 100, no repeats. Press # after each one."],
              ["#FFC21A", "Hear it & claim it", "Win and you're paid on the same call — cash to your bank, airtime and data to your line."],
            ].map(([c, t, b], i) => (
              <div key={t} className="lh-card" style={{ padding: 22, display: "flex", flexDirection: "column", gap: 10 }}>
                <div className="lh-d" style={{ fontSize: 40, fontWeight: 900, color: c }}>{i + 1}</div>
                <b style={{ fontSize: 17 }}>{t}</b>
                <span className="lh-muted" style={{ fontSize: 14 }}>{b}</span>
              </div>
            ))}
          </div>
        </section>

        <section id="prizes" className="w-sec" style={{ paddingTop: 0 }}>
          <div><div className="lh-eyebrow">Games &amp; prizes</div><h2 className="lh-d w-h2" style={{ marginTop: 10 }}>Pick your game. <span className="lh-grad">Pick your luck.</span></h2></div>
          <div className="g3">
            {enabled.map((g, i) => (
              <div key={g} className="lh-card" style={{ padding: 24, display: "flex", flexDirection: "column", gap: 12, ...(i === 0 ? { borderColor: "#FF4D1F", boxShadow: "0 30px 60px -36px rgba(255, 77, 31,.7)" } : {}) }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span className="lh-d" style={{ fontSize: 30, fontWeight: 900, color: GAME[g].color }}>Pick {g}</span>
                  <span className={`lh-chip ${GAME[g].chip}`}>Press {Number(g) - 2}</span>
                </div>
                <b style={{ fontSize: 18 }}>{GAME[g].title}</b>
                <span className="lh-muted" style={{ fontSize: 14 }}>{GAME[g].body}</span>
              </div>
            ))}
          </div>
          {ms.length > 0 && (
            <div className="lh-card" style={{ padding: "22px 24px", display: "flex", gap: 24, alignItems: "center", flexWrap: "wrap", background: "linear-gradient(90deg,#33176B,#1D0C42)", borderColor: "#3B2366" }}>
              <div className="lh-d" style={{ fontSize: 22, fontWeight: 900 }}>Lucky callers</div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>{ms.map((m) => <span key={m} className="lh-chip gold">{ord(m)}</span>)}</div>
              <div style={{ fontSize: 14, color: "#DCD3F2", flex: 1, minWidth: 240 }}>The {msText} caller each day gets bonus airtime straight to their line — and still plays as normal.</div>
            </div>
          )}
        </section>

        <section className="w-sec" style={{ paddingTop: 0 }}>
          <div className="two">
            <div className="lh-card" style={{ padding: "clamp(22px,3vw,36px)", display: "flex", flexDirection: "column", gap: 14 }}>
              <div className="lh-eyebrow">Call dropped?</div>
              <h2 className="lh-d w-h2">Your prize waits <span className="lh-grad">{s.claimWindowHours} hours.</span></h2>
              <p style={{ color: "#DCD3F2", lineHeight: 1.6 }}>Ran out of airtime or lost signal before you finished claiming? Call back and we&apos;ll pick up where you left off — or claim right here with a code sent to your phone.</p>
              <Link href="/claim" className="lh-btn lh-btn-glow" style={{ alignSelf: "flex-start" }}>Claim a prize online</Link>
            </div>
            <div className="lh-card" style={{ padding: "clamp(22px,3vw,36px)", display: "flex", flexDirection: "column", gap: 14 }}>
              <div className="lh-eyebrow">Fair by design</div>
              <h2 className="lh-d w-h2">A sealed draw every 60 seconds.</h2>
              <p style={{ color: "#DCD3F2", lineHeight: 1.6 }}>Each minute&apos;s winning number is locked in before the minute starts and published after it ends. Anyone can check that no draw was ever changed.</p>
              <Link href="/fairness" className="lh-btn lh-btn-ghost" style={{ alignSelf: "flex-start" }}>Check any draw</Link>
            </div>
          </div>
        </section>

        <section id="faq" className="w-sec" style={{ paddingTop: 0 }}>
          <div className="two">
            <div>
              <div className="lh-eyebrow">FAQ</div>
              <h2 className="lh-d w-h2" style={{ marginTop: 10 }}>Good to know</h2>
              <p style={{ color: "#DCD3F2", marginTop: 12, lineHeight: 1.6 }}>Still stuck? Our support team answers every message.</p>
            </div>
            <div className="faq">
              <details open><summary>How much does a call cost?</summary><p>{rate[0].toUpperCase() + rate.slice(1)} on every network, charged like any call from the moment it connects. A typical game takes about a minute.</p></details>
              <details><summary>How do I get my cash prize?</summary><p>On the same call: choose your bank, type your account number twice, and we confirm the account name with your bank before paying.</p></details>
              <details><summary>What if my call drops before I claim?</summary><p>Your prize waits {s.claimWindowHours} hours. Call back from the same number, or claim on this website with a code sent by SMS.</p></details>
              <details><summary>How are winners chosen?</summary><p>A new winning number is drawn every 60 seconds by a secure random generator, sealed before the minute starts. Nobody — including us — can change it.</p></details>
              <details><summary>Who can play?</summary><p>Anyone 18 or older calling from a Nigerian number. Please play for fun and only spend what you can afford.</p></details>
              <details><summary>Will you text me after I play?</summary><p>No. Results and claims happen on the call. The only SMS we send is the code to claim on this website.</p></details>
            </div>
          </div>
        </section>

        <section id="support" className="w-sec" style={{ paddingTop: 0 }}>
          <div className="two">
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div className="lh-eyebrow">Support</div>
              <h2 className="lh-d w-h2">Talk to a real person</h2>
              <div className="lh-card" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 10, fontSize: 15 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}><span className="lh-muted">Email</span><a href={`mailto:${info.supportEmail}`} style={{ fontWeight: 700 }}>{info.supportEmail}</a></div>
                {info.supportPhone && <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}><span className="lh-muted">Phone</span><a href={`tel:${info.supportPhone.replace(/\s/g, "")}`} style={{ fontWeight: 700 }}>{info.supportPhone}</a></div>}
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}><span className="lh-muted">Hours</span><b>{info.supportHours}</b></div>
              </div>
              <Socials links={info.social} />
            </div>
            <ContactForm />
          </div>
        </section>
      </div>
      <SiteFooter rate={rate} />
    </div>
  );
}

function Socials({ links }: { links: { tiktok: string; instagram: string; facebook: string } }) {
  const items = [
    { href: links.tiktok, label: "TikTok", svg: <><path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5" /><path d="M14 3c.5 2.5 2.3 4 5 4" /></> },
    { href: links.instagram, label: "Instagram", svg: <><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.2" cy="6.8" r=".8" fill="#FBF8FF" /></> },
    { href: links.facebook, label: "Facebook", svg: <path d="M14.5 21v-8h2.7l.4-3.2h-3.1V7.9c0-.9.3-1.6 1.6-1.6h1.7V3.5c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.3H8.5V13h2.7v8" /> },
  ].filter((i) => i.href);
  if (!items.length) return null;
  return (
    <div style={{ display: "flex", gap: 10 }}>
      {items.map((i) => (
        <a key={i.label} href={i.href} target="_blank" rel="noopener noreferrer" aria-label={i.label} style={{ width: 48, height: 48, borderRadius: 14, background: "#1A0B3A", border: "1px solid #3F2478", display: "grid", placeItems: "center" }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FBF8FF" strokeWidth="2" strokeLinecap="round" aria-hidden="true">{i.svg}</svg>
        </a>
      ))}
    </div>
  );
}
