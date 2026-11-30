import "server-only";
import { randomInt } from "node:crypto";
import type { Network, Prize, PrizeSource, PrizeType } from "@prisma/client";
import { decrypt, encrypt, maskAccount } from "./crypto";
import { prisma } from "./db";
import { candidateBanks, gateway } from "./payments";
import { makeRef } from "./prize-engine";
import { getSettings } from "./settings";
import { lagosDayStart } from "./time";

const rng = (max: number) => randomInt(0, Math.max(1, max));
const MAX_ATTEMPTS = 5;

/** What's left of today's prize pool (sandbox prizes don't count). */
export async function budgetLeftKobo() {
  const s = await getSettings();
  const since = lagosDayStart();
  const [won, billed] = await Promise.all([
    prisma.prize.aggregate({ where: { sandbox: false, status: { not: "EXPIRED" }, wonAt: { gte: since } }, _sum: { amountKobo: true } }),
    // Optional top-up: a share of today's call revenue (billed minutes × rate) joins the pool.
    s.pool.revenueSharePct > 0 && s.billing.rateKobo > 0
      ? prisma.call.aggregate({ where: { provider: { not: "simulator" }, startedAt: { gte: since } }, _sum: { billedMinutes: true } })
      : null,
  ]);
  const share = Math.floor(((billed?._sum.billedMinutes ?? 0) * s.billing.rateKobo * s.pool.revenueSharePct) / 100);
  return s.pool.dailyBudgetKobo + share - (won._sum.amountKobo ?? 0);
}

export async function createPrize(input: {
  phone: string;
  type: PrizeType;
  amountKobo: number;
  dataBundle?: string;
  network: Network;
  source?: PrizeSource;
  playId?: string;
  luckyMilestone?: number;
  sandbox?: boolean;
}) {
  const s = await getSettings();
  for (let i = 0; i < 5; i++) {
    try {
      return await prisma.prize.create({
        data: {
          ref: makeRef(rng),
          phone: input.phone,
          type: input.type,
          amountKobo: input.amountKobo,
          dataBundle: input.dataBundle,
          network: input.network,
          source: input.source ?? "GAME",
          playId: input.playId,
          luckyMilestone: input.luckyMilestone,
          sandbox: !!input.sandbox,
          expiresAt: new Date(Date.now() + s.claimWindowHours * 3_600_000),
        },
      });
    } catch (e) {
      if (i === 4 || !(e instanceof Error) || !/Unique constraint/.test(e.message)) throw e;
    }
  }
  throw new Error("unreachable");
}

/** Prizes this number can still claim (within the window, not yet settled). */
export function claimablePrizes(phone: string, sandbox = false) {
  return prisma.prize.findMany({
    where: { phone, sandbox, status: { in: ["UNCLAIMED", "FAILED"] }, expiresAt: { gt: new Date() } },
    orderBy: { wonAt: "asc" },
    include: { play: { select: { game: true, picks: true } } },
  });
}

export type ResolvedAccount = { bankCode: string; bankName: string; accountName: string };

/**
 * Bank-name check. `bankKey` is the IVR key (1–3 from settings, "5" = other bank, found from the
 * account number's check digit), or a bank code from the website.
 */
export async function resolveAccount(bankKeyOrCode: string, account: string, sandbox = false): Promise<{ ok: true; value: ResolvedAccount } | { ok: false; error: string }> {
  if (!/^\d{10}$/.test(account)) return { ok: false, error: "Account numbers have 10 digits." };
  const s = await getSettings();
  const gw = gateway(sandbox);
  const menu = s.banks.find((b) => b.key === bankKeyOrCode || b.code === bankKeyOrCode);
  if (menu) {
    const r = await gw.lookupAccount(menu.code, account);
    return r.ok ? { ok: true, value: { bankCode: menu.code, bankName: menu.name, accountName: r.value.name } } : { ok: false, error: r.error };
  }
  const other = candidateBanks(account);
  const direct = other.find((b) => b.code === bankKeyOrCode);
  for (const b of direct ? [direct] : other.slice(0, 6)) {
    const r = await gw.lookupAccount(b.code, account);
    if (r.ok) return { ok: true, value: { bankCode: b.code, bankName: b.name, accountName: r.value.name } };
  }
  return { ok: false, error: "We couldn't find that account at a Nigerian bank." };
}

async function attempt(prize: Prize, kind: string, ok: boolean, raw: unknown, error?: string) {
  await prisma.payoutAttempt.create({
    data: { prizeId: prize.id, kind, reference: `${prize.ref}-${kind}-${prize.attempts + 1}-${Date.now()}`, ok, response: (raw ?? null) as object, error },
  });
}

function retryAt(attempts: number) {
  return new Date(Date.now() + Math.min(60, 5 * 2 ** attempts) * 60_000);
}

/** Pays cash prizes to one verified account. Returns how many were paid. */
export async function payCash(prizeIds: string[], acct: ResolvedAccount & { account: string }, channel: "CALL" | "WEB" | "ADMIN", sandbox = false) {
  let paid = 0;
  let failed = 0;
  let paidKobo = 0;
  const gw = gateway(sandbox);
  for (const id of prizeIds) {
    // Claim the prize atomically so the call and the website can never pay it twice.
    const locked = await prisma.prize.updateMany({
      where: { id, type: "CASH", status: { in: ["UNCLAIMED", "FAILED"] }, expiresAt: { gt: new Date() } },
      data: {
        status: "PROCESSING",
        claimedVia: channel,
        bankCode: acct.bankCode,
        bankName: acct.bankName,
        accountName: acct.accountName,
        accountMasked: maskAccount(acct.account),
        accountEnc: encrypt(acct.account),
      },
    });
    if (!locked.count) continue;
    const prize = (await prisma.prize.findUnique({ where: { id } }))!;
    const r = await gw.transfer({
      amountKobo: prize.amountKobo,
      bankCode: acct.bankCode,
      account: acct.account,
      accountName: acct.accountName,
      reference: `${prize.ref}-${prize.attempts + 1}`,
      narration: `Call & Win prize ${prize.ref}`,
    });
    await attempt(prize, "transfer", r.ok, r.raw, r.ok ? undefined : r.error);
    if (r.ok) {
      paid++;
      paidKobo += prize.amountKobo;
      await prisma.prize.update({ where: { id }, data: { status: "PAID", settledAt: new Date(), attempts: { increment: 1 }, lastError: null, nextRetryAt: null } });
    } else {
      failed++;
      await prisma.prize.update({
        where: { id },
        data: { status: "FAILED", attempts: { increment: 1 }, lastError: r.error, nextRetryAt: r.retryable && prize.attempts + 1 < MAX_ATTEMPTS ? retryAt(prize.attempts + 1) : null },
      });
    }
  }
  return { paid, failed, paidKobo };
}

/** Credits an airtime or data prize to the number it was won on. */
export async function creditPrize(id: string, channel: "CALL" | "WEB" | "ADMIN", sandbox = false) {
  const locked = await prisma.prize.updateMany({
    where: { id, type: { in: ["AIRTIME", "DATA"] }, status: { in: ["UNCLAIMED", "FAILED"] }, expiresAt: { gt: new Date() } },
    data: { status: "PROCESSING", claimedVia: channel },
  });
  if (!locked.count) return { ok: false as const, error: "Already settled or expired." };
  const prize = (await prisma.prize.findUnique({ where: { id } }))!;
  const gw = gateway(sandbox);
  const reference = `${prize.ref}-${prize.attempts + 1}`;
  const r =
    prize.type === "AIRTIME"
      ? await gw.airtime({ amountKobo: prize.amountKobo, phone: prize.phone, network: prize.network, reference })
      : await gw.data({ amountKobo: prize.amountKobo, bundle: prize.dataBundle ?? "", phone: prize.phone, network: prize.network, reference });
  await attempt(prize, prize.type === "AIRTIME" ? "airtime" : "data", r.ok, r.raw, r.ok ? undefined : r.error);
  if (r.ok) {
    await prisma.prize.update({ where: { id }, data: { status: "CREDITED", settledAt: new Date(), attempts: { increment: 1 }, lastError: null, nextRetryAt: null } });
    return { ok: true as const, prize };
  }
  await prisma.prize.update({
    where: { id },
    data: { status: "FAILED", attempts: { increment: 1 }, lastError: r.error, nextRetryAt: r.retryable && prize.attempts + 1 < MAX_ATTEMPTS ? retryAt(prize.attempts + 1) : null },
  });
  return { ok: false as const, error: r.error };
}

/** Retries a failed prize (cron or admin). Cash needs the stored, encrypted account. */
export async function retryPrize(id: string, channel: "ADMIN" | "CALL" = "ADMIN") {
  const prize = await prisma.prize.findUnique({ where: { id } });
  if (!prize || prize.status !== "FAILED") return { ok: false, error: "Only failed prizes can be retried." };
  if (prize.type !== "CASH") {
    const r = await creditPrize(id, channel, prize.sandbox);
    return r.ok ? { ok: true } : { ok: false, error: r.error };
  }
  if (!prize.accountEnc || !prize.bankCode || !prize.accountName) return { ok: false, error: "No verified account on file yet — the winner must claim first." };
  const r = await payCash([id], { bankCode: prize.bankCode, bankName: prize.bankName ?? "", accountName: prize.accountName, account: decrypt(prize.accountEnc) }, channel, prize.sandbox);
  return r.paid ? { ok: true } : { ok: false, error: "Transfer failed again." };
}
