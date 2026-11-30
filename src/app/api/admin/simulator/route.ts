import { randomBytes } from "node:crypto";
import { z } from "zod";
import { ok, readJson, requireAdmin } from "@/lib/api";
import { prisma } from "@/lib/db";
import { handleIvr } from "@/lib/ivr/engine";
import { CAN } from "@/lib/session";

export const runtime = "nodejs";

/**
 * The admin call simulator drives the REAL IVR engine with provider "simulator":
 * sandbox mode (no money moves, stats excluded) and an optional fixed draw number.
 */
const Body = z.object({
  callId: z.string().max(80).optional(),
  from: z.string().min(7).max(20),
  event: z.enum(["start", "input", "timeout", "end"]),
  digits: z.string().max(20).optional(),
  drawNumber: z.number().int().min(1).max(100).optional(),
});

export async function POST(req: Request) {
  const a = await requireAdmin(CAN.simulate);
  if ("error" in a) return a.error;
  const r = await readJson(req, Body);
  if ("error" in r) return r.error;
  const externalId = r.data.callId ?? `sim-${randomBytes(6).toString("hex")}`;
  const reply = await handleIvr({
    provider: "simulator",
    externalId,
    from: r.data.from,
    event: r.data.event,
    digits: r.data.digits,
    sandbox: true,
    drawOverride: r.data.drawNumber,
  });
  if (reply.hangup && r.data.event !== "end" && reply.callId) {
    await handleIvr({ provider: "simulator", externalId, from: r.data.from, event: "end" });
  }
  const call = reply.callId ? await prisma.call.findUnique({ where: { id: reply.callId }, select: { state: true } }) : null;
  return ok({ ...reply, callId: externalId, state: call?.state ?? null });
}
