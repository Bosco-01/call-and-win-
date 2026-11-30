import "server-only";
import { NextResponse } from "next/server";
import type { z, ZodTypeAny } from "zod";
import type { AdminRole } from "@prisma/client";
import { prisma } from "./db";
import { currentAdmin, type SessionAdmin } from "./session";

export const ok = <T>(data: T, init?: ResponseInit) => NextResponse.json(data, init);
export const fail = (status: number, message: string, extra?: Record<string, unknown>) => NextResponse.json({ error: message, ...extra }, { status });

export async function readJson<S extends ZodTypeAny>(req: Request, schema: S): Promise<{ data: z.infer<S> } | { error: Response }> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return { error: fail(400, "We couldn't read that request.") };
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return { error: fail(400, parsed.error.issues[0]?.message ?? "Please check the form.") };
  return { data: parsed.data };
}

/** Admin guard: signed in, and (optionally) allowed by role. */
export async function requireAdmin(allowed?: (r: AdminRole) => boolean): Promise<{ admin: SessionAdmin } | { error: Response }> {
  const admin = await currentAdmin();
  if (!admin) return { error: fail(401, "Please sign in.") };
  if (allowed && !allowed(admin.role)) return { error: fail(403, "Your role can't do that.") };
  return { admin };
}

export async function audit(adminId: string | null, action: string, target?: string, details?: Record<string, unknown>) {
  await prisma.auditLog.create({ data: { adminId, action, target, details: (details ?? undefined) as object | undefined } });
}
