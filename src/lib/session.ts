import "server-only";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import type { AdminRole } from "@prisma/client";
import { prisma } from "./db";

/**
 * Two kinds of session:
 *  - admin: staff signed in to the dashboard (8 hours)
 *  - claim: a player who proved they own a phone number with the SMS code (30 minutes)
 */
const ADMIN_COOKIE = "cw_admin";
const CLAIM_COOKIE = "cw_claim";

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_SECRET must be set (16+ chars)");
  return new TextEncoder().encode(s);
}

async function sign(payload: Record<string, unknown>, aud: string, seconds: number) {
  return new SignJWT(payload).setProtectedHeader({ alg: "HS256" }).setAudience(aud).setIssuedAt().setExpirationTime(`${seconds}s`).sign(secret());
}

async function read(name: string, aud: string) {
  const token = (await cookies()).get(name)?.value;
  if (!token) return null;
  try {
    return (await jwtVerify(token, secret(), { audience: aud })).payload;
  } catch {
    return null;
  }
}

const cookieOpts = (maxAge: number) => ({ httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge });

export async function startAdminSession(adminId: string) {
  (await cookies()).set(ADMIN_COOKIE, await sign({ sub: adminId }, "admin", 8 * 3600), cookieOpts(8 * 3600));
}
export async function endAdminSession() {
  (await cookies()).delete(ADMIN_COOKIE);
}
export async function currentAdmin() {
  const p = await read(ADMIN_COOKIE, "admin");
  if (!p?.sub) return null;
  const admin = await prisma.admin.findUnique({ where: { id: String(p.sub) } });
  return admin?.active ? admin : null;
}
export type SessionAdmin = NonNullable<Awaited<ReturnType<typeof currentAdmin>>>;

/** What each role may do (PRD 7.2). */
export const CAN = {
  configure: (r: AdminRole) => r === "SUPER" || r === "OPERATIONS",
  payouts: (r: AdminRole) => r === "SUPER" || r === "FINANCE",
  blacklist: (r: AdminRole) => r !== "SUPPORT",
  team: (r: AdminRole) => r === "SUPER",
  simulate: (r: AdminRole) => r !== "SUPPORT",
  seeFullNumbers: (r: AdminRole) => r === "SUPER" || r === "FINANCE",
};

export async function startClaimSession(phone: string) {
  (await cookies()).set(CLAIM_COOKIE, await sign({ phone }, "claim", 30 * 60), cookieOpts(30 * 60));
}
export async function claimPhone(): Promise<string | null> {
  const p = await read(CLAIM_COOKIE, "claim");
  return typeof p?.phone === "string" ? p.phone : null;
}
export async function endClaimSession() {
  (await cookies()).delete(CLAIM_COOKIE);
}
