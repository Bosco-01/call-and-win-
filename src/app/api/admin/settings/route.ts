import { z } from "zod";
import { audit, fail, ok, readJson, requireAdmin } from "@/lib/api";
import { DEFAULT_SETTINGS, getSettings, saveSetting, type Settings } from "@/lib/settings";
import { CAN } from "@/lib/session";

/**
 * Update one settings document. Changes apply to future plays only (FRD-8): the engine reads
 * settings at the moment of each play, and nothing already played is recalculated.
 */
const KEYS = Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[];
const Body = z.object({ key: z.enum(KEYS as [keyof Settings, ...(keyof Settings)[]]), value: z.unknown() });

function validate(key: keyof Settings, value: unknown): string | null {
  const v = value as Record<string, unknown>;
  if (key === "games") {
    for (const g of ["3", "4", "5"]) {
      const c = (v as Settings["games"])[g as "3"];
      if (!c) return `Missing Pick ${g}.`;
      const sum = c.mix.cash + c.mix.airtime + c.mix.data;
      if (Math.round(sum) !== 100) return `Pick ${g}'s prize mix must add up to 100% (it's ${sum}%).`;
      if (!(c.cashScale > 0 && c.cashScale <= 1)) return `Pick ${g}'s cash scale must be between 0 and 1.`;
    }
  }
  if (key === "pool") {
    const p = v as Settings["pool"];
    if (p.maxCashKobo > 100_000_00) return "The largest cash prize can't be more than ₦100,000.";
    if (p.dailyBudgetKobo < 0) return "The daily budget can't be negative.";
  }
  if (key === "cashTiers") {
    for (const t of v as unknown as Settings["cashTiers"]) {
      if (t.minKobo > t.maxKobo) return `Tier ${t.name}: minimum is above maximum.`;
      if (t.maxKobo > 100_000_00) return `Tier ${t.name}: above the ₦100,000 cap.`;
    }
  }
  if (key === "banks") {
    const keys = (v as unknown as Settings["banks"]).map((b) => b.key);
    if (keys.includes("4") || keys.includes("5")) return "Keys 4 and 5 are reserved (4 does nothing, 5 is other banks).";
  }
  return null;
}

export async function GET() {
  const a = await requireAdmin();
  if ("error" in a) return a.error;
  return ok({ settings: await getSettings() });
}

export async function PUT(req: Request) {
  const a = await requireAdmin(CAN.configure);
  if ("error" in a) return a.error;
  const r = await readJson(req, Body);
  if ("error" in r) return r.error;
  const problem = validate(r.data.key, r.data.value);
  if (problem) return fail(400, problem);
  const before = (await getSettings())[r.data.key];
  await saveSetting(r.data.key, r.data.value as Settings[typeof r.data.key], a.admin.id);
  await audit(a.admin.id, "settings.update", r.data.key, { before: before as unknown as Record<string, unknown>, after: r.data.value as Record<string, unknown> });
  return ok({ ok: true });
}
