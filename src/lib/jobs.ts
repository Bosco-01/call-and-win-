import "server-only";
import { prisma } from "./db";
import { ensureDrawsAhead } from "./draws";
import { retryPrize } from "./game";
import { getSettings } from "./settings";

/** One pass of the background work. Safe to run every minute, and to run twice. */
export async function tick() {
  const s = await getSettings();
  const now = new Date();
  await ensureDrawsAhead(true);

  const expired = await prisma.prize.updateMany({
    where: { status: { in: ["UNCLAIMED", "FAILED"] }, expiresAt: { lte: now } },
    data: { status: "EXPIRED", nextRetryAt: null },
  });

  const due = await prisma.prize.findMany({
    where: { status: "FAILED", nextRetryAt: { lte: now }, expiresAt: { gt: now } },
    select: { id: true },
    take: 50,
  });
  let retried = 0;
  for (const p of due) {
    const r = await retryPrize(p.id, "ADMIN");
    if (r.ok) retried++;
  }

  // Fraud: bursts of calls from one number (auto-diallers aiming at lucky milestones).
  const since = new Date(now.getTime() - s.fraud.burstMinutes * 60_000);
  const bursts = await prisma.call.groupBy({
    by: ["phone"],
    where: { startedAt: { gte: since }, provider: { not: "simulator" } },
    _count: { _all: true },
    having: { phone: { _count: { gte: s.fraud.burstCalls } } },
  });
  let flagged = 0;
  for (const b of bursts) {
    const open = await prisma.fraudFlag.findFirst({ where: { kind: "dialler", subject: b.phone, status: "open" } });
    if (open) continue;
    await prisma.fraudFlag.create({ data: { kind: "dialler", subject: b.phone, details: `${b._count._all} calls in ${s.fraud.burstMinutes} minutes.` } });
    flagged++;
  }

  // Fraud: one bank account collecting prizes for many different numbers (last 7 days).
  const week = new Date(now.getTime() - 7 * 86_400_000);
  const shared = await prisma.prize.groupBy({
    by: ["bankCode", "accountMasked", "accountName"],
    where: { type: "CASH", status: "PAID", settledAt: { gte: week }, sandbox: false, accountMasked: { not: null } },
    _count: { phone: true },
    _sum: { amountKobo: true },
  });
  for (const a of shared) {
    const phones = await prisma.prize.findMany({
      where: { type: "CASH", status: "PAID", settledAt: { gte: week }, bankCode: a.bankCode, accountMasked: a.accountMasked, accountName: a.accountName },
      distinct: ["phone"],
      select: { phone: true },
    });
    if (phones.length < s.fraud.sharedAccountPhones) continue;
    const subject = `${a.accountName ?? ""} ${a.accountMasked ?? ""}`.trim();
    if (await prisma.fraudFlag.findFirst({ where: { kind: "shared_account", subject, status: "open" } })) continue;
    await prisma.fraudFlag.create({ data: { kind: "shared_account", subject, details: `Received prizes won by ${phones.length} different numbers this week.` } });
    flagged++;
  }

  return { expired: expired.count, retried, flagged };
}
