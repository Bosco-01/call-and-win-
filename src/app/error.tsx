"use client";

import Link from "next/link";
import { useEffect } from "react";

/** Branded fallback when a page fails on the server (e.g. the database is unreachable). */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="lh lh-stage claim-shell" style={{ placeItems: "center", textAlign: "center", padding: 24 }}>
      <div className="lh-glowbg" />
      <div style={{ display: "flex", flexDirection: "column", gap: 16, alignItems: "center", maxWidth: 420 }}>
        <span className="lh-d" style={{ fontSize: 20, fontWeight: 900 }}>Call <span className="lh-amp">&amp;</span> Win</span>
        <h1 className="lh-d" style={{ fontSize: 30, fontWeight: 900, lineHeight: 1.1 }}>Bad line — <span className="lh-grad">try again</span></h1>
        <p className="lh-muted" style={{ lineHeight: 1.6 }}>Something went wrong on our side. Any prize you&apos;ve won is safe.</p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
          <button type="button" className="lh-btn lh-btn-glow" onClick={reset}>Try again</button>
          <Link href="/" className="lh-btn lh-btn-ghost">Go home</Link>
        </div>
        {error.digest && <span className="lh-muted mono" style={{ fontSize: 11 }}>Error {error.digest}</span>}
      </div>
    </main>
  );
}
