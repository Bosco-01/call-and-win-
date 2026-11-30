import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { fail, ok } from "@/lib/api";
import { handleIvr } from "@/lib/ivr/engine";

export const runtime = "nodejs";

/**
 * IVR webhook. InterVas (or any provider) calls this on every call event and gets back what to
 * play and what to collect. Generic shape:
 *
 *   POST /api/ivr/intervas   header  x-ivr-key: <IVR_WEBHOOK_SECRET>
 *   { "callId": "...", "from": "08034564412", "event": "start" | "input" | "timeout" | "end",
 *     "digits": "42", "durationSec": 95 }
 *
 *   → { "say": ["Welcome to Call and Win! …"], "gather": { "type": "number", "finishOnKey": "#",
 *       "maxDigits": 3, "timeoutSec": 12 } | null, "hangup": false }
 *
 * InterVas field names are mapped below; adjust `fromProvider` once their API docs arrive.
 */
const Body = z.object({
  callId: z.string().min(1).max(200),
  from: z.string().min(7).max(20),
  event: z.enum(["start", "input", "timeout", "end"]),
  digits: z.string().max(20).optional(),
  durationSec: z.number().int().min(0).max(86_400).optional(),
});

function fromProvider(provider: string, raw: Record<string, unknown>) {
  if (provider !== "intervas") return raw;
  // Accept InterVas-style names alongside the generic ones (sessionId, msisdn, dtmf…).
  return {
    callId: raw.callId ?? raw.sessionId ?? raw.session_id,
    from: raw.from ?? raw.msisdn ?? raw.caller,
    event: raw.event ?? raw.status,
    digits: raw.digits ?? raw.dtmf ?? raw.input,
    durationSec: raw.durationSec ?? raw.duration,
  };
}

function keyOk(req: Request) {
  const want = process.env.IVR_WEBHOOK_SECRET;
  if (!want) return process.env.NODE_ENV !== "production";
  const got = req.headers.get("x-ivr-key") ?? new URL(req.url).searchParams.get("key") ?? "";
  const a = Buffer.from(got);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  if (provider === "simulator") return fail(404, "Use the admin simulator.");
  if (!keyOk(req)) return fail(401, "Bad webhook key.");
  let raw: Record<string, unknown>;
  try {
    raw = await req.json();
  } catch {
    return fail(400, "Invalid JSON.");
  }
  const parsed = Body.safeParse(fromProvider(provider, raw));
  if (!parsed.success) return fail(400, parsed.error.issues[0]?.message ?? "Invalid event.");
  const r = await handleIvr({ provider, externalId: parsed.data.callId, from: parsed.data.from, event: parsed.data.event, digits: parsed.data.digits, durationSec: parsed.data.durationSec });
  return ok({ say: r.say, gather: r.gather, hangup: r.hangup });
}

