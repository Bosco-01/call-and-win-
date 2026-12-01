import "server-only";
import { prisma } from "./db";
import { DEFAULT_PROMPTS } from "./ivr/prompts";

/**
 * Admin-editable configuration. Each key is one JSON document in the Setting table; missing keys
 * fall back to these defaults (which also document the decisions on the canvas).
 */
export type GameConfig = {
  enabled: boolean;
  /** Share of wins that are cash / airtime / data (sums to 100). */
  mix: { cash: number; airtime: number; data: number };
  /** Multiplier on cash amounts: smaller for games with better odds, so every game has equal value. */
  cashScale: number;
};

export type Tier = { name: string; minKobo: number; maxKobo: number; weight: number };

export type Settings = {
  games: Record<"3" | "4" | "5", GameConfig>;
  cashTiers: Tier[];
  airtimeAmountsKobo: number[];
  dataValuesKobo: number[];
  /** Data bundle per network per prize value (kobo → label). */
  dataBundles: Record<string, Record<string, string>>;
  pool: { dailyBudgetKobo: number; revenueSharePct: number; maxCashKobo: number };
  lucky: { milestones: number[]; resetHour: number; amountsKobo: Record<string, number>; minCallSec: number; onePerNumberPerDay: boolean };
  banks: { key: string; name: string; code: string }[];
  billing: { rateKobo: number };
  claimWindowHours: number;
  fraud: { burstCalls: number; burstMinutes: number; sharedAccountPhones: number };
  responsiblePlay: { reminders: boolean; everyMinutes: number };
  prompts: Record<string, string>;
};

export const DEFAULT_SETTINGS: Settings = {
  games: {
    "3": { enabled: true, mix: { cash: 70, airtime: 20, data: 10 }, cashScale: 1 },
    "4": { enabled: true, mix: { cash: 45, airtime: 35, data: 20 }, cashScale: 0.75 },
    "5": { enabled: true, mix: { cash: 20, airtime: 45, data: 35 }, cashScale: 0.6 },
  },
  cashTiers: [
    { name: "Small", minKobo: 1_000_00, maxKobo: 5_000_00, weight: 70 },
    { name: "Medium", minKobo: 5_001_00, maxKobo: 25_000_00, weight: 24 },
    { name: "Big", minKobo: 25_001_00, maxKobo: 50_000_00, weight: 5 },
    { name: "Top", minKobo: 50_001_00, maxKobo: 100_000_00, weight: 1 },
  ],
  airtimeAmountsKobo: [200_00, 500_00, 1_000_00, 2_000_00],
  dataValuesKobo: [500_00, 1_000_00, 2_000_00],
  dataBundles: {
    MTN: { "50000": "500 MB · 7 days", "100000": "1 GB · 30 days", "200000": "2.5 GB · 30 days" },
    AIRTEL: { "50000": "500 MB · 7 days", "100000": "1.5 GB · 30 days", "200000": "3 GB · 30 days" },
    GLO: { "50000": "1 GB · 7 days", "100000": "2 GB · 30 days", "200000": "4.5 GB · 30 days" },
    NINE_MOBILE: { "50000": "500 MB · 7 days", "100000": "1 GB · 30 days", "200000": "2.5 GB · 30 days" },
  },
  pool: { dailyBudgetKobo: 3_500_000_00, revenueSharePct: 0, maxCashKobo: 100_000_00 },
  lucky: { milestones: [100, 200, 500], resetHour: 0, amountsKobo: { "100": 500_00, "200": 1_000_00, "500": 2_000_00 }, minCallSec: 10, onePerNumberPerDay: true },
  banks: [
    { key: "1", name: "Opay", code: "999992" },
    { key: "2", name: "Palmpay", code: "999991" },
    { key: "3", name: "Moniepoint", code: "50515" },
  ],
  billing: { rateKobo: 0 },
  claimWindowHours: 12,
  fraud: { burstCalls: 20, burstMinutes: 15, sharedAccountPhones: 3 },
  responsiblePlay: { reminders: false, everyMinutes: 20 },
  prompts: DEFAULT_PROMPTS,
};

let cache: { at: number; value: Settings } | null = null;

export async function getSettings(): Promise<Settings> {
  if (cache && Date.now() - cache.at < 5_000) return cache.value;
  let rows: { key: string; value: unknown }[] = [];
  try {
    rows = await prisma.setting.findMany();
  } catch (e) {
    // Database unreachable: run on defaults rather than taking the whole site down.
    console.error("[settings] using defaults —", (e as Error).message);
    return structuredClone(DEFAULT_SETTINGS);
  }
  const merged = structuredClone(DEFAULT_SETTINGS) as Record<string, unknown>;
  for (const r of rows) {
    const base = merged[r.key];
    merged[r.key] = base && typeof base === "object" && !Array.isArray(base) && r.value && typeof r.value === "object" && !Array.isArray(r.value)
      ? { ...(base as object), ...(r.value as object) }
      : r.value;
  }
  cache = { at: Date.now(), value: merged as Settings };
  return cache.value;
}

export async function saveSetting<K extends keyof Settings>(key: K, value: Settings[K], adminId?: string) {
  await prisma.setting.upsert({ where: { key }, create: { key, value: value as object, updatedBy: adminId }, update: { value: value as object, updatedBy: adminId } });
  cache = null;
}

export function naira(kobo: number) {
  return "₦" + Math.round(kobo / 100).toLocaleString("en-NG");
}

/** How the IVR reads money: "25,000 naira". */
export function spokenNaira(kobo: number) {
  return `${Math.round(kobo / 100).toLocaleString("en-NG")} naira`;
}
