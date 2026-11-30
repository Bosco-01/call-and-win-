import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { maskPhone, NETWORK_LABEL } from "@/lib/phone";
import { CAN, currentAdmin } from "@/lib/session";
import { CallsClient, type CallRow, type FlagRow, type BlockRow } from "./CallsClient";

export const metadata: Metadata = { title: "Admin · Calls & fraud" };
export const dynamic = "force-dynamic";

export default async function CallsPage({ searchParams }: { searchParams: Promise<{ q?: string; sim?: string }> }) {
  const admin = (await currentAdmin())!;
  const sp = await searchParams;
  const full = CAN.seeFullNumbers(admin.role);
  const show = (p: string) => (full ? "0" + p.replace(/^\+234/, "") : maskPhone(p));
  const sim = sp.sim === "1";

  const [calls, flags, blocked] = await Promise.all([
    prisma.call.findMany({
      where: sim ? { provider: "simulator" } : { provider: { not: "simulator" } },
      orderBy: { startedAt: "desc" },
      take: 200,
      include: { plays: { select: { game: true, picks: true, won: true } } },
    }),
    prisma.fraudFlag.findMany({ where: { status: "open" }, orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.caller.findMany({ where: { blacklisted: true }, orderBy: { blacklistedAt: "desc" }, take: 200 }),
  ]);

  const callRows: CallRow[] = calls.map((c) => ({
    id: c.id,
    phone: show(c.phone),
    rawPhone: full ? "0" + c.phone.replace(/^\+234/, "") : null,
    network: NETWORK_LABEL[c.network] ?? c.network,
    startedAt: c.startedAt.toISOString(),
    durationSec: c.durationSec,
    billedMinutes: c.billedMinutes,
    dayCount: c.dayCount,
    plays: c.plays.length,
    wins: c.plays.filter((p) => p.won).length,
    endReason: c.endReason,
    live: !c.endedAt,
    transcript: (Array.isArray(c.transcript) ? c.transcript : []) as CallRow["transcript"],
  }));
  const flagRows: FlagRow[] = flags.map((f) => ({ id: f.id, kind: f.kind, subject: f.subject.startsWith("+234") ? show(f.subject) : f.subject, details: f.details, createdAt: f.createdAt.toISOString() }));
  const blockRows: BlockRow[] = blocked.map((b) => ({ phone: show(b.phone), raw: "0" + b.phone.replace(/^\+234/, ""), reason: b.blacklistReason, at: b.blacklistedAt?.toISOString() ?? null }));

  return <CallsClient calls={callRows} flags={flagRows} blocked={blockRows} canBlock={CAN.blacklist(admin.role)} sim={sim} />;
}
