import "server-only";
import { PrismaClient } from "@prisma/client";

// Accept the variable names Vercel's database integrations use, as ContentVoice does.
if (!process.env.DATABASE_URL) {
  const name = ["POSTGRES_PRISMA_URL", "POSTGRES_URL", "DATABASE_URL_UNPOOLED", "POSTGRES_URL_NON_POOLING"].find((n) => process.env[n]?.trim());
  if (name) process.env.DATABASE_URL = process.env[name];
}

const g = globalThis as unknown as { __cwPrisma?: PrismaClient };
export const prisma = g.__cwPrisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") g.__cwPrisma = prisma;
