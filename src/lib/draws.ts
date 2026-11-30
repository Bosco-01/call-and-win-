import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { prisma } from "./db";
import { sha256 } from "./crypto";
import { addMinutes, minuteStart } from "./time";

/**
 * Sealed per-minute draws (commit–reveal).
 * Each minute's winning number (1–100) and a random secret are generated well in advance;
 * only hash = sha256("<minute ISO>:<number>:<secret>") is public until the minute has ended.
 */
export const AHEAD_MINUTES = 180;

export function drawHash(minute: Date, number: number, secret: string) {
  return sha256(`${minute.toISOString()}:${number}:${secret}`);
}

function newDraw(minute: Date) {
  const number = randomInt(1, 101);
  const secret = randomBytes(16).toString("hex");
  return { minute, number, secret, hash: drawHash(minute, number, secret) };
}

let lastEnsured = 0;

/** Makes sure sealed draws exist from the current minute to AHEAD_MINUTES ahead. Cheap to call often. */
export async function ensureDrawsAhead(force = false) {
  const now = Date.now();
  if (!force && now - lastEnsured < 30_000) return;
  lastEnsured = now;
  const start = minuteStart();
  const end = addMinutes(start, AHEAD_MINUTES);
  const existing = await prisma.draw.findMany({ where: { minute: { gte: start, lte: end } }, select: { minute: true } });
  const have = new Set(existing.map((d) => d.minute.getTime()));
  const rows = [];
  for (let m = start; m <= end; m = addMinutes(m, 1)) if (!have.has(m.getTime())) rows.push(newDraw(m));
  if (rows.length) await prisma.draw.createMany({ data: rows, skipDuplicates: true });
}

/** The draw a play made now is checked against (creating it if somehow missing). */
export async function currentDraw(at = new Date()) {
  const minute = minuteStart(at);
  const found = await prisma.draw.findUnique({ where: { minute } });
  if (found) return found;
  const d = newDraw(minute);
  await prisma.draw.createMany({ data: [d], skipDuplicates: true });
  return (await prisma.draw.findUnique({ where: { minute } }))!;
}

/** Public view: future/current minutes show only the hash; ended minutes reveal number + secret. */
export function publicDraw(d: { minute: Date; number: number; secret: string; hash: string }, now = new Date()) {
  const ended = addMinutes(d.minute, 1) <= now;
  return {
    minute: d.minute.toISOString(),
    hash: d.hash,
    revealed: ended,
    number: ended ? d.number : null,
    secret: ended ? d.secret : null,
  };
}
