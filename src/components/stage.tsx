/** Shared Lucky Hour stage pieces (from the canvas). Server-safe — pure markup + CSS animation. */

/** The Call & Win lockup (public/brand). `size` is the old text size; the image is ~2.2x that tall. Dark-background version — the whole app is dark. */
export function Logo({ size = 20, tagline = false }: { size?: number; tagline?: boolean }) {
  const h = Math.round(size * (tagline ? 2.9 : 2.2));
  const [w0, h0] = tagline ? [1100, 491] : [1100, 415];
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={tagline ? "/brand/logo-full-dark.png" : "/brand/logo-dark.png"} alt="Call & Win" width={Math.round((h * w0) / h0)} height={h} style={{ display: "block", height: h, width: "auto" }} />
  );
}

export function Bulbs({ n = 14 }: { n?: number }) {
  return (
    <div className="lh-bulbs" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="lh-bulb" />
      ))}
    </div>
  );
}

/** Flip-digit counter that ticks from `from` up to `to` (3 steps), e.g. 097 → 100. */
export function FlipCounter({ to, size = 64 }: { to: number; size?: number }) {
  const seq = [to - 3, to - 2, to - 1, to].map((n) => String(Math.max(0, n)).padStart(3, "0"));
  return (
    <div className="lh-d" style={{ display: "flex", gap: 8, justifyContent: "center", fontSize: size, fontWeight: 900 }} aria-label={`Caller number ${to}`}>
      {[0, 1, 2].map((pos) => (
        <span key={pos} className="lh-tile" style={{ width: size * 1.1, height: size * 1.4 }} aria-hidden="true">
          <span className="lh-flip">
            <span>
              {seq.map((s, i) => (
                <span key={i} style={i === 3 ? { color: "#FFC21A" } : undefined}>
                  {s[pos]}
                </span>
              ))}
            </span>
          </span>
        </span>
      ))}
    </div>
  );
}

export function Spots() {
  return (
    <>
      <div className="lh-spot" style={{ left: "6%" }} />
      <div className="lh-spot r" style={{ right: "4%" }} />
      <div className="lh-glowbg" />
    </>
  );
}

export function Confetti() {
  const bits = [
    ["#FFC21A", "-120px", "-140px", "220deg"],
    ["#FF4D1F", "110px", "-150px", "-200deg"],
    ["#FF8F00", "-60px", "-190px", "160deg"],
    ["#FFC21A", "80px", "-200px", "300deg"],
    ["#FBF8FF", "-150px", "-70px", "120deg"],
    ["#FF4D1F", "150px", "-80px", "-140deg"],
  ];
  return (
    <>
      {bits.map(([c, x, y, r], i) => (
        <span key={i} className="lh-conf" style={{ left: "50%", top: 0, background: c, ["--x" as string]: x, ["--y" as string]: y, ["--r" as string]: r } as React.CSSProperties} />
      ))}
    </>
  );
}

export function Icon({ d, size = 20, stroke = "currentColor" }: { d: string; size?: number; stroke?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export const PHONE_PATH = "M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3A2 2 0 0 1 18.5 19.5 15 15 0 0 1 4.5 5.5a2 2 0 0 1 2-2Z";
