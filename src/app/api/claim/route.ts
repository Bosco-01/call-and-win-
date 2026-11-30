import { z } from "zod";
import { fail, ok, readJson } from "@/lib/api";
import { claimablePrizes, creditPrize, payCash, resolveAccount } from "@/lib/game";
import { OTHER_BANKS } from "@/lib/payments";
import { checkClaimCode, sendClaimCode } from "@/lib/otp";
import { maskPhone, normalizePhone } from "@/lib/phone";
import { rateLimit } from "@/lib/rate-limit";
import { claimPhone, endClaimSession, startClaimSession } from "@/lib/session";
import { getSettings } from "@/lib/settings";

export const runtime = "nodejs";

/**
 * Website claim (PRD 5.10), one endpoint with actions:
 *  start  {phone}              → SMS code
 *  verify {phone, code}        → claim session (30 min)
 *  list                        → claimable + recently settled/expired prizes
 *  lookup {bank, account}      → account name (bank-name check)
 *  pay    {bank, account}      → pays ALL claimable cash prizes to that one account
 *  credit                      → credits all claimable airtime/data to the verified number
 *  logout
 */
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), phone: z.string().min(7) }),
  z.object({ action: z.literal("verify"), phone: z.string().min(7), code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code.") }),
  z.object({ action: z.literal("list") }),
  z.object({ action: z.literal("lookup"), bank: z.string().min(1), account: z.string().regex(/^\d{10}$/, "Account numbers have 10 digits.") }),
  z.object({ action: z.literal("pay"), bank: z.string().min(1), account: z.string().regex(/^\d{10}$/, "Account numbers have 10 digits.") }),
  z.object({ action: z.literal("credit") }),
  z.object({ action: z.literal("logout") }),
]);

function view(p: Awaited<ReturnType<typeof claimablePrizes>>[number]) {
  return {
    id: p.id,
    ref: p.ref,
    type: p.type,
    amountKobo: p.amountKobo,
    dataBundle: p.dataBundle,
    status: p.status,
    wonAt: p.wonAt.toISOString(),
    expiresAt: p.expiresAt.toISOString(),
    source: p.source,
    network: p.network,
    game: p.play?.game ?? null,
    picks: p.play?.picks ?? [],
    luckyMilestone: p.luckyMilestone,
    claimedVia: p.claimedVia,
    accountMasked: p.accountMasked,
    bankName: p.bankName,
    accountName: p.accountName,
  };
}

export async function POST(req: Request) {
  const r = await readJson(req, Body);
  if ("error" in r) return r.error;
  const body = r.data;
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";

  if (body.action === "start") {
    const phone = normalizePhone(body.phone);
    if (!phone) return fail(400, "Enter the Nigerian number you called from, like 0803 456 4412.");
    if (!rateLimit(`claim-sms:${phone}`, 1, 30_000).ok || !rateLimit(`claim-sms-ip:${ip}`, 10, 3_600_000).ok) return fail(429, "Please wait a moment before asking for another code.");
    try {
      const s = await sendClaimCode(phone);
      if (!s.ok) return fail(429, s.error);
    } catch (e) {
      console.error("[claim:sms]", e);
      return fail(502, "We couldn't send the SMS right now. Please try again.");
    }
    return ok({ phone, masked: maskPhone(phone) });
  }

  if (body.action === "verify") {
    const phone = normalizePhone(body.phone);
    if (!phone) return fail(400, "That number doesn't look right.");
    const err = await checkClaimCode(phone, body.code);
    if (err) return fail(400, err);
    await startClaimSession(phone);
    return ok({ ok: true });
  }

  if (body.action === "logout") {
    await endClaimSession();
    return ok({ ok: true });
  }

  const phone = await claimPhone();
  if (!phone) return fail(401, "Your session ended. Please verify your number again.");

  if (body.action === "list") {
    const { prisma } = await import("@/lib/db");
    const s = await getSettings();
    const [claimable, recent] = await Promise.all([
      claimablePrizes(phone),
      prisma.prize.findMany({
        where: { phone, sandbox: false, status: { in: ["PAID", "CREDITED", "EXPIRED", "PROCESSING"] }, wonAt: { gte: new Date(Date.now() - 2 * 86_400_000) } },
        orderBy: { wonAt: "desc" },
        take: 10,
        include: { play: { select: { game: true, picks: true } } },
      }),
    ]);
    return ok({ phone, masked: maskPhone(phone), claimable: claimable.map(view), recent: recent.map(view), banks: s.banks.map((b) => ({ code: b.code, name: b.name })), others: OTHER_BANKS, claimWindowHours: s.claimWindowHours });
  }

  if (body.action === "lookup") {
    if (!rateLimit(`claim-lookup:${phone}`, 10, 600_000).ok) return fail(429, "Too many checks. Please wait a few minutes.");
    const res = await resolveAccount(body.bank, body.account);
    return res.ok ? ok(res.value) : fail(400, res.error);
  }

  if (body.action === "pay") {
    const res = await resolveAccount(body.bank, body.account);
    if (!res.ok) return fail(400, res.error);
    const cash = (await claimablePrizes(phone)).filter((p) => p.type === "CASH").map((p) => p.id);
    if (!cash.length) return fail(409, "There are no cash prizes left to pay.");
    const paid = await payCash(cash, { ...res.value, account: body.account }, "WEB");
    return ok({ ...paid, accountName: res.value.accountName, bankName: res.value.bankName });
  }

  // credit
  const credits = (await claimablePrizes(phone)).filter((p) => p.type !== "CASH");
  if (!credits.length) return fail(409, "There are no airtime or data prizes left to credit.");
  const results = [];
  for (const p of credits) results.push({ ref: p.ref, ...(await creditPrize(p.id, "WEB")) });
  return ok({ results: results.map((x) => ({ ref: x.ref, ok: x.ok })) });
}
