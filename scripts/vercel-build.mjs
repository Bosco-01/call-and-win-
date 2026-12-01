/**
 * Vercel build: prisma generate → migrate deploy → first admin → next build.
 * Uses whichever database variable the connected integration provides, and fails with a
 * plain explanation (instead of a crashing site) when no database is connected.
 */
import { execSync } from "node:child_process";
import { findDbUrl } from "./db-url.mjs";

const run = (cmd, env = process.env) => execSync(cmd, { stdio: "inherit", env });

const direct = findDbUrl("direct");
if (!direct) {
  console.error(`
──────────────────────────────────────────────────────────────────────
 Call & Win needs a Postgres database, and none is connected.

 In Vercel: Project → Storage → create/connect a Postgres database
 (Neon works), or Settings → Environment Variables → add DATABASE_URL
 for Production and Preview. Then redeploy.

 Accepted variable names: DATABASE_URL, DATABASE_URL_UNPOOLED,
 POSTGRES_URL_NON_POOLING, POSTGRES_PRISMA_URL, POSTGRES_URL.
──────────────────────────────────────────────────────────────────────
`);
  process.exit(1);
}

console.log(`[build] database: using ${direct.name} for migrations`);
const env = { ...process.env, DATABASE_URL: direct.url };
run("npx prisma generate", env);
run("npx prisma migrate deploy", env);

if (process.env.SEED_ADMIN_PASSWORD) run("npx tsx prisma/seed.ts", env);
else console.warn("[build] warning: SEED_ADMIN_PASSWORD is not set — no admin login exists until you add it (with SEED_ADMIN_EMAIL) and redeploy.");
for (const k of ["AUTH_SECRET", "ENCRYPTION_KEY", "CRON_SECRET", "IVR_WEBHOOK_SECRET"]) {
  if (!process.env[k]) console.warn(`[build] warning: ${k} is not set — see .env.example.`);
}
run("npx next build");
