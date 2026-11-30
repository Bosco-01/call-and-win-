/**
 * Pure prize logic (no database), so it can be unit-tested.
 *
 * Fairness rules (decisions board):
 *  - A play wins when this minute's number is among the picks. Odds = picks ÷ 100. Never altered.
 *  - The prize TYPE comes from the game's mix; the AMOUNT from weighted tiers, scaled by the game's
 *    cashScale so a Pick 5 win is smaller than a Pick 3 win (equal value per game).
 *  - Budget: if the day's pool can't cover a cash amount, it is reduced to what's left — the win
 *    itself is never taken away. When the pool is empty, wins become the smallest airtime prize.
 */
import type { GameConfig, Settings, Tier } from "./settings";

export type Rng = (maxExclusive: number) => number; // integer in [0, max)

export type PrizeDecision = {
  type: "CASH" | "AIRTIME" | "DATA";
  amountKobo: number;
  dataBundle?: string;
  reducedByBudget: boolean;
};

export function isWin(picks: number[], drawNumber: number) {
  return picks.includes(drawNumber);
}

export function validPicks(picks: number[], game: number) {
  return picks.length === game && new Set(picks).size === game && picks.every((n) => Number.isInteger(n) && n >= 1 && n <= 100);
}

function weighted<T>(items: { item: T; weight: number }[], rng: Rng): T {
  const total = items.reduce((s, i) => s + Math.max(0, i.weight), 0);
  let r = rng(Math.max(1, total));
  for (const i of items) {
    r -= Math.max(0, i.weight);
    if (r < 0) return i.item;
  }
  return items[items.length - 1].item;
}

function pickTier(tiers: Tier[], rng: Rng) {
  return weighted(tiers.map((t) => ({ item: t, weight: t.weight })), rng);
}

/** Round down to the nearest ₦100. */
const round100 = (kobo: number) => Math.floor(kobo / 100_00) * 100_00;

export function decidePrize(opts: {
  game: GameConfig;
  settings: Pick<Settings, "cashTiers" | "airtimeAmountsKobo" | "dataValuesKobo" | "dataBundles" | "pool">;
  network: string;
  budgetLeftKobo: number;
  rng: Rng;
}): PrizeDecision {
  const { game, settings, network, rng } = opts;
  const budget = Math.max(0, opts.budgetLeftKobo);
  const smallestAirtime = Math.min(...settings.airtimeAmountsKobo);

  if (budget < smallestAirtime) return { type: "AIRTIME", amountKobo: smallestAirtime, reducedByBudget: true };

  const type = weighted<PrizeDecision["type"]>(
    [
      { item: "CASH", weight: game.mix.cash },
      { item: "AIRTIME", weight: game.mix.airtime },
      { item: "DATA", weight: game.mix.data },
    ],
    rng,
  );

  if (type === "CASH") {
    const tier = pickTier(settings.cashTiers, rng);
    const span = Math.max(0, tier.maxKobo - tier.minKobo);
    let amount = round100((tier.minKobo + rng(span + 1)) * game.cashScale);
    amount = Math.min(amount, settings.pool.maxCashKobo);
    amount = Math.max(amount, 100_00);
    if (amount > budget) return { type: "CASH", amountKobo: Math.max(100_00, round100(budget)), reducedByBudget: true };
    return { type: "CASH", amountKobo: amount, reducedByBudget: false };
  }

  if (type === "AIRTIME") {
    const options = settings.airtimeAmountsKobo.filter((a) => a <= budget);
    const amount = options[rng(options.length)] ?? smallestAirtime;
    return { type: "AIRTIME", amountKobo: amount, reducedByBudget: options.length < settings.airtimeAmountsKobo.length };
  }

  const values = settings.dataValuesKobo.filter((v) => v <= budget);
  if (!values.length) return { type: "AIRTIME", amountKobo: smallestAirtime, reducedByBudget: true };
  const value = values[rng(values.length)];
  const bundle = settings.dataBundles[network]?.[String(value)] ?? settings.dataBundles.MTN?.[String(value)] ?? "Data bundle";
  return { type: "DATA", amountKobo: value, dataBundle: bundle, reducedByBudget: values.length < settings.dataValuesKobo.length };
}

/** Lucky-caller award decision for this call's position in the day. */
export function luckyMilestoneFor(dayCount: number, milestones: number[]) {
  return milestones.includes(dayCount) ? dayCount : null;
}

/** CW-7F3K-91 */
export function makeRef(rng: Rng) {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const pick = (n: number) => Array.from({ length: n }, () => A[rng(A.length)]).join("");
  return `CW-${pick(4)}-${String(rng(100)).padStart(2, "0")}`;
}
