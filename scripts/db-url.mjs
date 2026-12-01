/**
 * Finds the Postgres connection string under the names Vercel's database integrations use,
 * so connecting Neon / Supabase / Vercel Postgres works without renaming variables.
 * Migrations want a direct (unpooled) connection; the app prefers the pooled one.
 */
const DIRECT = ["DATABASE_URL_UNPOOLED", "POSTGRES_URL_NON_POOLING", "DIRECT_URL", "DATABASE_URL", "POSTGRES_PRISMA_URL", "POSTGRES_URL"];
const POOLED = ["DATABASE_URL", "POSTGRES_PRISMA_URL", "POSTGRES_URL", "DATABASE_URL_UNPOOLED", "POSTGRES_URL_NON_POOLING", "DIRECT_URL"];

export function findDbUrl(kind = "pooled", env = process.env) {
  for (const name of kind === "direct" ? DIRECT : POOLED) {
    const v = env[name]?.trim();
    if (v) return { name, url: v };
  }
  return null;
}
