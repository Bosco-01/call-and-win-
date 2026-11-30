import bcrypt from "bcryptjs";
import { z } from "zod";
import { audit, fail, ok, readJson } from "@/lib/api";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { endAdminSession, startAdminSession } from "@/lib/session";

const Body = z.object({ email: z.string().trim().toLowerCase().email("Enter your work email."), password: z.string().min(1, "Enter your password.") });

export async function POST(req: Request) {
  const r = await readJson(req, Body);
  if ("error" in r) return r.error;
  if (!rateLimit(`admin-login:${r.data.email}`, 6, 15 * 60_000).ok) return fail(429, "Too many attempts. Wait 15 minutes.");
  const admin = await prisma.admin.findUnique({ where: { email: r.data.email } });
  if (!admin?.active || !(await bcrypt.compare(r.data.password, admin.passwordHash))) return fail(401, "That email and password don't match.");
  await prisma.admin.update({ where: { id: admin.id }, data: { lastLoginAt: new Date() } });
  await startAdminSession(admin.id);
  await audit(admin.id, "admin.login");
  return ok({ ok: true });
}

export async function DELETE() {
  await endAdminSession();
  return ok({ ok: true });
}
