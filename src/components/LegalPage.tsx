import { SiteFooter, SiteNav } from "@/components/site";
import { rateText } from "@/lib/site";

export async function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  const rate = await rateText();
  return (
    <div className="lh" style={{ minHeight: "100vh" }}>
      <div className="wrap">
        <SiteNav home={false} />
        <article style={{ maxWidth: 760, padding: "clamp(28px,5vw,60px) 0 80px", display: "flex", flexDirection: "column", gap: 16, lineHeight: 1.7, color: "#DCCBE6" }} className="legal">
          <div className="lh-eyebrow">Last updated {updated}</div>
          <h1 className="lh-d" style={{ fontSize: "clamp(32px,5vw,56px)", fontWeight: 900, color: "#FFF4EA", lineHeight: 1 }}>{title}</h1>
          <p className="lh-chip gold" style={{ alignSelf: "flex-start" }}>Draft — to be reviewed by Maekandex legal before launch</p>
          {children}
        </article>
      </div>
      <SiteFooter rate={rate} />
    </div>
  );
}
