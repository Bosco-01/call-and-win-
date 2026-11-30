import { z } from "zod";
import { audit, fail, ok, readJson, requireAdmin } from "@/lib/api";
import { prisma } from "@/lib/db";
import { normalizePhone } from "@/lib/phone";
import { CAN } from "@/lib/session";

/** Resolve a fraud flag: dismiss it, or act on it (a dialler flag blacklists the number). */
const Body = z.object({ action: z.enum(["dismiss", "act"]) });

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await requireAdmin(CAN.blacklist);
  if ("error" in a) return a.error;
  const { id } = await ctx.params;
  const r = await readJson(req, Body);
  if ("error" in r) return r.error;
  const flag = await prisma.fraudFlag.findUnique({ where: { id } });
  if (!flag || flag.status !== "open") return fail(404, "That flag is already resolved.");
  if (r.data.action === "act" && flag.kind === "dialler") {
    const phone = normalizePhone(flag.subject);
    if (phone) await prisma.caller.update({ where: { phone }, data: { blacklisted: true, blacklistReason: "Auto-dialler pattern", blacklistedAt: new Date() } });
  }
  await prisma.fraudFlag.update({ where: { id }, data: { status: r.data.action === "act" ? "actioned" : "dismissed", resolvedAt: new Date(), resolvedBy: a.admin.id } });
  await audit(a.admin.id, `flag.${r.data.action}`, flag.subject, { kind: flag.kind });
  return ok({ ok: true });
}
