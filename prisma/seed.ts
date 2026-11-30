/**
 * First super admin (SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD) and, with --demo, demo admins.
 * Settings need no seed: missing keys fall back to the defaults in src/lib/settings.ts.
 */
import { existsSync } from "node:fs";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

if (!process.env.DATABASE_URL && existsSync(".env")) process.loadEnvFile(".env");
const prisma = new PrismaClient();

async function main() {
  const email = (process.env.SEED_ADMIN_EMAIL || "admin@callandwin.local").toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!password || password.length < 10) throw new Error("Set SEED_ADMIN_PASSWORD (10+ characters) to create the first admin.");
  await prisma.admin.upsert({
    where: { email },
    create: { email, name: "Super admin", role: "SUPER", passwordHash: await bcrypt.hash(password, 11) },
    update: {},
  });
  console.log(`Super admin ready: ${email}`);
  if (process.argv.includes("--demo")) {
    const demo = [
      { email: "ops@callandwin.local", name: "Ops admin", role: "OPERATIONS" as const },
      { email: "finance@callandwin.local", name: "Finance admin", role: "FINANCE" as const },
      { email: "support@callandwin.local", name: "Support agent", role: "SUPPORT" as const },
    ];
    for (const d of demo) await prisma.admin.upsert({ where: { email: d.email }, create: { ...d, passwordHash: await bcrypt.hash(password, 11) }, update: {} });
    console.log("Demo admins: ops@, finance@, support@callandwin.local (same password).");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
