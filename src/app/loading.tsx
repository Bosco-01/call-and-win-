import { Bulbs, FlipCounter } from "@/components/stage";

/** Lucky-counter splash while a page streams in. */
export default function Loading() {
  return (
    <div className="lh lh-stage claim-shell" style={{ placeItems: "center" }} aria-busy="true" aria-label="Loading">
      <div className="lh-glowbg" />
      <div style={{ borderRadius: 24, padding: 16, background: "#1A0B3A", border: "1px solid #3B2366", display: "flex", flexDirection: "column", gap: 12 }}>
        <Bulbs n={12} />
        <FlipCounter to={100} size={52} />
        <Bulbs n={12} />
      </div>
    </div>
  );
}
