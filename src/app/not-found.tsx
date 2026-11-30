import Link from "next/link";
import { Logo } from "@/components/stage";

export default function NotFound() {
  return (
    <main className="lh lh-stage claim-shell" style={{ placeItems: "center", textAlign: "center", padding: 24 }}>
      <div className="c-spot" />
      <div style={{ display: "flex", flexDirection: "column", gap: 16, alignItems: "center", maxWidth: 420 }}>
        <Logo size={20} />
        <div className="lh-d" style={{ fontSize: 96, fontWeight: 900, lineHeight: 1 }}><span className="lh-grad">404</span></div>
        <h1 className="lh-d" style={{ fontSize: 24, fontWeight: 900 }}>Wrong number</h1>
        <p className="lh-muted" style={{ lineHeight: 1.6 }}>This page doesn&apos;t exist. Your luck is still waiting on the home page.</p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
          <Link href="/" className="lh-btn lh-btn-glow">Go home</Link>
          <Link href="/claim" className="lh-btn lh-btn-ghost">Claim a prize</Link>
        </div>
      </div>
    </main>
  );
}
