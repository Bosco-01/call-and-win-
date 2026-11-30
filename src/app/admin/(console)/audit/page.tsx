import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";

export const metadata: Metadata = { title: "Admin · Audit log" };
export const dynamic = "force-dynamic";

const LABEL: Record<string, string> = {
  "admin.login": "Signed in",
  "admin.login_failed": "Failed sign-in",
  "settings.update": "Changed settings",
  "prize.retry": "Retried a payout",
  "prize.mark_paid": "Marked a prize as paid",
  "caller.blacklist": "Blocked a number",
  "caller.unblacklist": "Unblocked a number",
  "flag.act": "Acted on a fraud flag",
  "flag.dismiss": "Dismissed a fraud flag",
};
const time = (d: Date) => d.toLocaleString("en-NG", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: "Africa/Lagos" });

function Changes({ details }: { details: unknown }) {
  if (!details || typeof details !== "object") return null;
  const d = details as Record<string, unknown>;
  if ("before" in d && "after" in d) {
    const before = d.before as Record<string, unknown> | null;
    const after = d.after as Record<string, unknown> | null;
    const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])].filter((k) => JSON.stringify(before?.[k]) !== JSON.stringify(after?.[k]));
    if (typeof before !== "object" || typeof after !== "object" || !keys.length) {
      return <code style={{ fontSize: 12 }}>{JSON.stringify(before)} → {JSON.stringify(after)}</code>;
    }
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
        {keys.slice(0, 8).map((k) => (
          <div key={k}>
            <b>{k}</b>: <span style={{ color: "#FF9B9B", textDecoration: "line-through" }}>{JSON.stringify(before?.[k])?.slice(0, 120)}</span> → <span style={{ color: "#5EE6A8" }}>{JSON.stringify(after?.[k])?.slice(0, 120)}</span>
          </div>
        ))}
        {keys.length > 8 && <span className="lh-muted">and {keys.length - 8} more</span>}
      </div>
    );
  }
  const text = Object.entries(d).filter(([, v]) => v != null && v !== "").map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`).join(" · ");
  return text ? <span className="lh-muted" style={{ fontSize: 12 }}>{text}</span> : null;
}

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ action?: string; page?: string }> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const where = sp.action ? { action: sp.action } : {};
  const [rows, total, actions] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, take: 50, skip: (page - 1) * 50, include: { admin: { select: { name: true, email: true, role: true } } } }),
    prisma.auditLog.count({ where }),
    prisma.auditLog.groupBy({ by: ["action"], _count: true }),
  ]);
  const href = (p: Record<string, string | number | undefined>) => {
    const q = new URLSearchParams(Object.entries({ action: sp.action, ...p }).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)]));
    return `/admin/audit${q.size ? `?${q}` : ""}`;
  };

  return (
    <>
      <div className="lh-head">
        <div>
          <div className="lh-eyebrow">Accountability</div>
          <h1 className="lh-d" style={{ fontSize: 30, fontWeight: 900, marginTop: 6 }}>Audit log</h1>
          <p className="lh-muted" style={{ marginTop: 6, fontSize: 14 }}>Every sign-in, settings change and payout action. Entries can&apos;t be edited or deleted.</p>
        </div>
      </div>
      <nav aria-label="Filter by action" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <Link href="/admin/audit" className="tab" aria-selected={!sp.action}>All <span style={{ opacity: 0.7 }}>{actions.reduce((a, x) => a + x._count, 0)}</span></Link>
        {actions.map((a) => (
          <Link key={a.action} href={href({ action: a.action, page: undefined })} className="tab" aria-selected={sp.action === a.action}>
            {LABEL[a.action] ?? a.action} <span style={{ opacity: 0.7 }}>{a._count}</span>
          </Link>
        ))}
      </nav>
      <div className="lh-tablebox">
        <table className="lh-table">
          <thead><tr><th scope="col">When</th><th scope="col">Who</th><th scope="col">What</th><th scope="col">On</th><th scope="col">Details</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td style={{ whiteSpace: "nowrap" }}>{time(r.createdAt)}</td>
                <td>{r.admin ? <><b>{r.admin.name}</b><div className="lh-muted" style={{ fontSize: 12 }}>{r.admin.role.toLowerCase()}</div></> : <span className="lh-muted">System</span>}</td>
                <td style={{ fontWeight: 700, color: r.action.endsWith("failed") ? "#FF9B9B" : undefined }}>{LABEL[r.action] ?? r.action}</td>
                <td>{r.target ?? "—"}</td>
                <td style={{ maxWidth: 520 }}><Changes details={r.details} /></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5} className="lh-muted" style={{ padding: 28, textAlign: "center" }}>Nothing logged yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {total > 50 && (
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          {page > 1 && <Link className="lh-btn lh-btn-ghost lh-btn-sm" href={href({ page: page - 1 })}>Newer</Link>}
          <span className="lh-muted" style={{ fontSize: 13 }}>Page {page} of {Math.ceil(total / 50)}</span>
          {page * 50 < total && <Link className="lh-btn lh-btn-ghost lh-btn-sm" href={href({ page: page + 1 })}>Older</Link>}
        </div>
      )}
    </>
  );
}
