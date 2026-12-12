import Link from "next/link";
import { siteInfo } from "@/lib/site";
import { Icon, Logo, PHONE_PATH } from "./stage";

export function SiteNav({ home = true }: { home?: boolean }) {
  return (
    <nav className="w-nav" aria-label="Main">
      <Link href="/" aria-label="Call and Win home"><Logo size={25} /></Link>
      {home ? (
        <div className="w-links">
          <a href="#how">How to play</a>
          <a href="#prizes">Prizes</a>
          <Link href="/fairness">Fairness</Link>
          <a href="#faq">FAQ</a>
          <a href="#support">Support</a>
        </div>
      ) : (
        <div className="w-links">
          <Link href="/#how">How to play</Link>
          <Link href="/fairness">Fairness</Link>
          <Link href="/#support">Support</Link>
        </div>
      )}
      <Link href="/claim" className="lh-btn lh-btn-ghost lh-btn-sm" style={{ borderColor: "#FF4D1F", color: "#FFBFA3" }}>Claim a prize</Link>
    </nav>
  );
}

export function CallButton({ big = true }: { big?: boolean }) {
  const s = siteInfo();
  return (
    <a href={s.tel} className="lh-btn lh-btn-glow" style={big ? { minHeight: 58, padding: "0 28px", fontSize: 16 } : undefined}>
      <Icon d={PHONE_PATH} size={20} />
      Call {s.dial}
    </a>
  );
}

export function SiteFooter({ rate }: { rate: string }) {
  const s = siteInfo();
  return (
    <footer style={{ borderTop: "1px solid #261150", padding: "28px 0 36px" }}>
      <div className="wrap" style={{ display: "flex", justifyContent: "space-between", gap: 20, flexWrap: "wrap", fontSize: 13, color: "#B5A8D9" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, maxWidth: 640 }}>
          <Logo size={16} tagline />
          <span>
            Operated by {s.operator}
            {s.licence ? ` · Licence ${s.licence}` : ""} · 18+ only. Calls cost {rate}. Play for fun — set your own limits.
          </span>
        </div>
        <div style={{ display: "flex", gap: 18, alignItems: "flex-end" }}>
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/fairness">Fairness</Link>
        </div>
      </div>
    </footer>
  );
}
