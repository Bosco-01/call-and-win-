"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Logo } from "./stage";

const NAV = [
  { href: "/admin", label: "Live overview" },
  { href: "/admin/prizes", label: "Prizes & payouts", badge: "failed" as const },
  { href: "/admin/calls", label: "Calls & fraud", badge: "flags" as const },
  { href: "/admin/settings", label: "Game & prize settings" },
  { href: "/admin/simulator", label: "Call simulator" },
  { href: "/admin/audit", label: "Audit log" },
];

export function AdminNav({ name, role, failed, flags }: { name: string; role: string; failed: number; flags: number }) {
  const path = usePathname();
  const router = useRouter();
  const counts = { failed, flags };
  const signOut = async () => {
    await fetch("/api/admin/login", { method: "DELETE" });
    router.push("/admin/login");
    router.refresh();
  };
  return (
    <aside className="lh-side">
      <Link href="/admin">
        <Logo size={18} />
        <span style={{ fontSize: 10, color: "#B5A8D9", letterSpacing: ".14em", fontWeight: 800, display: "block", marginTop: 4 }}>ADMIN</span>
      </Link>
      <nav className="lh-nav" aria-label="Admin">
        {NAV.map((n) => {
          const on = n.href === "/admin" ? path === "/admin" : path.startsWith(n.href);
          const c = n.badge ? counts[n.badge] : 0;
          return (
            <Link key={n.href} href={n.href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}>
              {n.label}
              {c > 0 && (
                <span className={`lh-chip ${n.badge === "failed" ? "bad" : "mag"}`} style={{ marginLeft: "auto", padding: "2px 8px" }}>
                  {c}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <div className="lh-card lh-hide-m" style={{ marginTop: "auto", padding: 14, display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ width: 36, height: 36, borderRadius: "50%", background: "linear-gradient(135deg,#FF4D1F,#FF8F00)", display: "grid", placeItems: "center", fontWeight: 900, fontSize: 13 }}>
          {name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase()}
        </span>
        <div style={{ fontSize: 12, flex: 1, minWidth: 0 }}>
          <b style={{ display: "block", fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</b>
          <span className="lh-muted">{role.charAt(0) + role.slice(1).toLowerCase()} admin</span>
        </div>
        <button type="button" onClick={signOut} className="lh-btn lh-btn-ghost lh-btn-sm" style={{ minHeight: 32, padding: "0 10px" }}>
          Sign out
        </button>
      </div>
    </aside>
  );
}
