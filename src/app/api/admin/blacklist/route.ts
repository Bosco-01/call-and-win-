import { z } from "zod";
import { audit, fail, ok, readJson, requireAdmin } from "@/lib/api";
import { prisma } from "@/lib/db";
import { detectNetwork, normalizePhone } from "@/lib/phone";
import { CAN } from "@/lib/session";

const Body = z.object({
  phone: z.string().min(7),
  blacklisted: z.boolean(),
  reason: z.string().trim().max(200).optional(),
});

export async function POST(req: Request) {
  const a = await requireAdmin(CAN.blacklist);
  if ("error" in a) return a.error;
  const r = await readJson(req, Body);
  if ("error" in r) return r.error;
  const phone = normalizePhone(r.data.phone);
  if (!phone) return fail(400, "Enter a Nigerian number like 0803 456 4412.");
  await prisma.caller.upsert({
    where: { phone },
    create: { phone, network: detectNetwork(phone), blacklisted: r.data.blacklisted, blacklistReason: r.data.reason, blacklistedAt: r.data.blacklisted ? new Date() : null },
    update: { blacklisted: r.data.blacklisted, blacklistReason: r.data.blacklisted ? (r.data.reason ?? "Manual") : null, blacklistedAt: r.data.blacklisted ? new Date() : null },
  });
  await audit(a.admin.id, r.data.blacklisted ? "caller.blacklist" : "caller.unblacklist", phone, { reason: r.data.reason });
  return ok({ ok: true });
}
