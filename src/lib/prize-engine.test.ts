import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { test } from "node:test";
import { decidePrize, isWin, luckyMilestoneFor, makeRef, validPicks } from "./prize-engine";

const rng = (max: number) => randomInt(0, Math.max(1, max));

const settings = {
  cashTiers: [
    { name: "Small", minKobo: 100000, maxKobo: 500000, weight: 70 },
    { name: "Top", minKobo: 5000100, maxKobo: 10000000, weight: 30 },
  ],
  airtimeAmountsKobo: [20000, 50000, 100000],
  dataValuesKobo: [50000, 100000],
  dataBundles: { MTN: { "50000": "500 MB", "100000": "1 GB" } },
  pool: { dailyBudgetKobo: 0, revenueSharePct: 0, maxCashKobo: 10000000 },
};
const pick3 = { enabled: true, mix: { cash: 70, airtime: 20, data: 10 }, cashScale: 1 };

test("a play wins only when the drawn number is picked", () => {
  assert.equal(isWin([7, 42, 88], 42), true);
  assert.equal(isWin([7, 41, 88], 42), false);
});

test("picks must be the right count, unique and 1–100", () => {
  assert.equal(validPicks([1, 2, 3], 3), true);
  assert.equal(validPicks([1, 1, 3], 3), false);
  assert.equal(validPicks([0, 2, 3], 3), false);
  assert.equal(validPicks([1, 2, 101], 3), false);
  assert.equal(validPicks([1, 2], 3), false);
});

test("cash never exceeds ₦100,000 or the budget left, and is a whole ₦100", () => {
  for (let i = 0; i < 2000; i++) {
    const budget = randomInt(20000, 20000000);
    const p = decidePrize({ game: pick3, settings, network: "MTN", budgetLeftKobo: budget, rng });
    assert.ok(p.amountKobo <= 10000000);
    if (p.type === "CASH") {
      assert.ok(p.amountKobo <= Math.max(10000, budget));
      assert.equal(p.amountKobo % 10000, 0);
    }
  }
});

test("an empty pool still pays a win — the smallest airtime prize", () => {
  const p = decidePrize({ game: pick3, settings, network: "MTN", budgetLeftKobo: 0, rng });
  assert.equal(p.type, "AIRTIME");
  assert.equal(p.amountKobo, 20000);
});

test("a smaller cashScale gives smaller cash prizes on average", () => {
  const avg = (scale: number) => {
    let sum = 0;
    let n = 0;
    for (let i = 0; i < 3000; i++) {
      const p = decidePrize({ game: { ...pick3, mix: { cash: 100, airtime: 0, data: 0 }, cashScale: scale }, settings, network: "MTN", budgetLeftKobo: 1e12, rng });
      sum += p.amountKobo;
      n++;
    }
    return sum / n;
  };
  assert.ok(avg(0.6) < avg(1));
});

test("data prizes carry the network's bundle", () => {
  const p = decidePrize({ game: { ...pick3, mix: { cash: 0, airtime: 0, data: 100 } }, settings, network: "MTN", budgetLeftKobo: 1e9, rng });
  assert.equal(p.type, "DATA");
  assert.ok(p.dataBundle === "500 MB" || p.dataBundle === "1 GB");
});

test("lucky milestones and references", () => {
  assert.equal(luckyMilestoneFor(100, [100, 200, 500]), 100);
  assert.equal(luckyMilestoneFor(101, [100, 200, 500]), null);
  assert.match(makeRef(rng), /^CW-[A-Z2-9]{4}-\d{2}$/);
});
