import { z } from "zod";
import { fail, ok, readJson } from "@/lib/api";
import { prisma } from "@/lib/db";
import { drawHash, ensureDrawsAhead, publicDraw } from "@/lib/draws";
import { normalizePhone } from "@/lib/phone";
import { rateLimit } from "@/lib/rate-limit";
import { addMinutes, minuteStart } from "@/lib/time";

export const runtime = "nodejs";

/** GET ?minute=ISO → one draw (verify it); no param → recent revealed draws + the next sealed one. */
export async function GET(req: Request) {
  await ensureDrawsAhead();
  const m = new URL(req.url).searchParams.get("minute");
  const now = new Date();
  if (m) {
    const minute = minuteStart(new Date(m));
    if (Number.isNaN(minute.getTime())) return fail(400, "Pick a valid date and minute.");
    const d = await prisma.draw.findUnique({ where: { minute } });
    if (!d) return fail(404, "No draw for that minute.");
    const pub = publicDraw(d, now);
    const plays = await prisma.play.count({ where: { drawMinute: minute, sandbox: false } });
    const winners = await prisma.play.count({ where: { drawMinute: minute, sandbox: false, won: true } });
    return ok({ draw: pub, plays, winners, matches: pub.revealed ? drawHash(d.minute, d.number, d.secret) === d.hash : null });
  }
  const current = minuteStart(now);
  const [recent, next] = await Promise.all([
    prisma.draw.findMany({ where: { minute: { lt: current } }, orderBy: { minute: "desc" }, take: 10 }),
    prisma.draw.findUnique({ where: { minute: addMinutes(current, 1) } }),
  ]);
  return ok({ recent: recent.map((d) => publicDraw(d, now)), next: next ? publicDraw(next, now) : null });
}

/** Contact form. */
const Contact = z.object({
  name: z.string().trim().min(2, "Tell us your name.").max(80),
  phone: z.string().trim().min(7, "Add the number you called from."),
  message: z.string().trim().min(10, "Tell us a little more (10+ characters).").max(2000),
});

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (!rateLimit(`contact:${ip}`, 5, 3_600_000).ok) return fail(429, "Too many messages. Please try again later.");
  const r = await readJson(req, Contact);
  if ("error" in r) return r.error;
  await prisma.contactMessage.create({ data: { name: r.data.name, phone: normalizePhone(r.data.phone) ?? r.data.phone, message: r.data.message } });
  return ok({ ok: true });
}
