import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { maskPhone } from "@/lib/phone";
import { CAN, currentAdmin } from "@/lib/session";
import { PrizesClient, type PrizeRow } from "./PrizesClient";

export const metadata: Metadata = { title: "Admin · Prizes" };
export const dynamic = "force-dynamic";

export default async function PrizesPage({ searchParams }: { searchParams: Promise<{ sandbox?: string }> }) {
  const admin = (await currentAdmin())!;
  const sp = await searchParams;
  const sandbox = sp.sandbox === "1";
  const prizes = await prisma.prize.findMany({
    where: { sandbox },
    orderBy: { wonAt: "desc" },
    take: 300,
    include: { payouts: { orderBy: { createdAt: "asc" } }, play: { select: { game: true, picks: true } } },
  });
  const full = CAN.seeFullNumbers(admin.role);
  const rows: PrizeRow[] = prizes.map((p) => ({
    id: p.id,
    ref: p.ref,
    phone: full ? "0" + p.phone.replace(/^\+234/, "") : maskPhone(p.phone),
    type: p.type,
    amountKobo: p.amountKobo,
    dataBundle: p.dataBundle,
    source: p.source,
    game: p.play ? `Pick ${p.play.game} · ${p.play.picks.join(" · ")}` : p.luckyMilestone ? `Lucky ${p.luckyMilestone}th caller` : "—",
    status: p.status,
    wonAt: p.wonAt.toISOString(),
    expiresAt: p.expiresAt.toISOString(),
    account: p.accountMasked ? `${p.bankName ?? ""} ${p.accountMasked}`.trim() : null,
    accountName: p.accountName,
    lastError: p.lastError,
    attempts: p.attempts,
    nextRetryAt: p.nextRetryAt?.toISOString() ?? null,
    claimedVia: p.claimedVia,
    timeline: p.payouts.map((a) => ({ at: a.createdAt.toISOString(), kind: a.kind, ok: a.ok, error: a.error })),
  }));
  return <PrizesClient rows={rows} canAct={CAN.payouts(admin.role)} sandbox={sandbox} />;
}
