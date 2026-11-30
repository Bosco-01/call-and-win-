import { z } from "zod";
import { audit, fail, ok, readJson, requireAdmin } from "@/lib/api";
import { prisma } from "@/lib/db";
import { retryPrize } from "@/lib/game";
import { CAN } from "@/lib/session";

/** Finance actions on one prize: retry a failed payout, or mark it paid by hand (with a note). */
const Body = z.object({
  action: z.enum(["retry", "mark_paid"]),
  note: z.string().trim().max(500).optional(),
});

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await requireAdmin(CAN.payouts);
  if ("error" in a) return a.error;
  const { id } = await ctx.params;
  const r = await readJson(req, Body);
  if ("error" in r) return r.error;
  const prize = await prisma.prize.findUnique({ where: { id } });
  if (!prize) return fail(404, "Prize not found.");

  if (r.data.action === "retry") {
    const res = await retryPrize(id, "ADMIN");
    await audit(a.admin.id, "prize.retry", prize.ref, { ok: res.ok, error: res.ok ? undefined : res.error });
    return res.ok ? ok({ ok: true }) : fail(409, res.error ?? "Retry failed.");
  }

  if (!r.data.note || r.data.note.length < 5) return fail(400, "Add a note explaining how it was paid.");
  if (!["FAILED", "UNCLAIMED"].includes(prize.status)) return fail(409, "Only unclaimed or failed prizes can be marked paid.");
  await prisma.prize.update({
    where: { id },
    data: { status: prize.type === "CASH" ? "PAID" : "CREDITED", settledAt: new Date(), claimedVia: "ADMIN", lastError: null, nextRetryAt: null },
  });
  await audit(a.admin.id, "prize.mark_paid", prize.ref, { note: r.data.note });
  return ok({ ok: true });
}
