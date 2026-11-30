import "server-only";
import { randomInt } from "node:crypto";
import { sha256 } from "./crypto";
import { prisma } from "./db";
import { sendSms } from "./sms";

const TTL = 10 * 60_000;

export async function sendClaimCode(phone: string) {
  const recent = await prisma.otpCode.count({ where: { phone, createdAt: { gte: new Date(Date.now() - 3_600_000) } } });
  if (recent >= 5) return { ok: false as const, error: "Too many codes requested. Please wait an hour." };
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await prisma.otpCode.create({ data: { phone, codeHash: sha256(`${phone}:${code}`), expiresAt: new Date(Date.now() + TTL) } });
  await sendSms(phone, `Your Call & Win claim code is ${code}. It expires in 10 minutes. Never share it.`);
  return { ok: true as const };
}

export async function checkClaimCode(phone: string, code: string) {
  const otp = await prisma.otpCode.findFirst({ where: { phone }, orderBy: { createdAt: "desc" } });
  if (!otp || otp.expiresAt < new Date()) return "That code has expired. Ask for a new one.";
  if (otp.attempts >= 5) return "Too many wrong tries. Ask for a new code.";
  if (otp.codeHash !== sha256(`${phone}:${code}`)) {
    await prisma.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    return "That code isn't right. Check the SMS and try again.";
  }
  await prisma.otpCode.deleteMany({ where: { phone } });
  return null;
}
