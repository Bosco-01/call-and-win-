import { redirect } from "next/navigation";
import { AdminNav } from "@/components/AdminNav";
import { prisma } from "@/lib/db";
import { currentAdmin } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const admin = await currentAdmin();
  if (!admin) redirect("/admin/login");
  const [failed, flags] = await Promise.all([
    prisma.prize.count({ where: { status: "FAILED", sandbox: false, expiresAt: { gt: new Date() } } }),
    prisma.fraudFlag.count({ where: { status: "open" } }),
  ]);
  return (
    <div className="lh lh-admin">
      <AdminNav name={admin.name} role={admin.role} failed={failed} flags={flags} />
      <main className="lh-main">{children}</main>
    </div>
  );
}
