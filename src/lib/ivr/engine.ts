import "server-only";
import { randomInt } from "node:crypto";
import type { Prize } from "@prisma/client";
import { prisma } from "../db";
import { currentDraw, ensureDrawsAhead } from "../draws";
import { budgetLeftKobo, claimablePrizes, createPrize, creditPrize, payCash, resolveAccount } from "../game";
import { detectNetwork, normalizePhone } from "../phone";
import { decidePrize, isWin, luckyMilestoneFor } from "../prize-engine";
import { getSettings, spokenNaira, type Settings } from "../settings";
import { lagosDay } from "../time";
import { ordinal, render } from "./prompts";

/**
 * The phone call as a state machine (IVR · Call flow board).
 * Every webhook event (start / input / timeout / end) loads the call, advances it and returns
 * what to say next and what input to collect. Providers (InterVas, the admin simulator) only
 * translate their own payloads to and from this shape.
 */
export type IvrEvent = {
  provider: string;
  externalId: string;
  from: string;
  event: "start" | "input" | "timeout" | "end";
  digits?: string;
  durationSec?: number;
  /** Simulator only: no money moves and this number is "drawn" (default: the real draw). */
  sandbox?: boolean;
  drawOverride?: number;
};

export type Gather = { type: "digit" | "number"; finishOnKey?: "#"; maxDigits: number; timeoutSec: number };
export type IvrReply = { callId: string | null; say: string[]; gather: Gather | null; hangup: boolean };

type Step = "menu" | "pick" | "again" | "bank" | "account" | "confirm" | "ended";
type State = {
  step: Step;
  attempts: number;
  counted: boolean;
  game?: number;
  picks: number[];
  cashBatch: string[];
  afterClaim: "menu" | "again";
  bankKey?: string;
  account?: string;
  verifyTries: number;
  hadPrizes: boolean;
  sandbox: boolean;
  drawOverride?: number;
  plays: number;
  remindedAt: number;
};

const DIGIT: Gather = { type: "digit", maxDigits: 1, timeoutSec: 8 };
const NUMBER: Gather = { type: "number", finishOnKey: "#", maxDigits: 3, timeoutSec: 12 };
const ACCOUNT: Gather = { type: "number", finishOnKey: "#", maxDigits: 10, timeoutSec: 20 };
const MAX_TRIES = 2; // re-prompts before ending the call
/** Read through a function so TypeScript doesn't keep the switch-case narrowing after wrong() mutates the step. */
const isEnded = (s: State) => s.step === "ended";

class Turn {
  say: string[] = [];
  gather: Gather | null = null;
  hangup = false;
  constructor(public s: Settings) {}
  p(id: string, vars: Record<string, string | number> = {}) {
    const t = this.s.prompts[id] ?? "";
    if (t) this.say.push(render(t, vars));
    return this;
  }
}

const site = () => process.env.SITE_SPOKEN || "call and win dot n g";
const rateText = (s: Settings) => (s.billing.rateKobo ? spokenNaira(s.billing.rateKobo) : "the standard rate");

function prizeText(p: Pick<Prize, "type" | "amountKobo" | "dataBundle">) {
  if (p.type === "CASH") return `${spokenNaira(p.amountKobo)} cash`;
  if (p.type === "AIRTIME") return `${spokenNaira(p.amountKobo)} airtime`;
  return `${p.dataBundle ?? "a data bundle"} of data`;
}

function bankMenuText(s: Settings) {
  return s.banks.map((b) => `Press ${b.key} for ${b.name}.`).join(" ");
}

function initialState(sandbox: boolean, drawOverride?: number): State {
  return { step: "menu", attempts: 0, counted: false, picks: [], cashBatch: [], afterClaim: "menu", verifyTries: 0, hadPrizes: false, sandbox, drawOverride, plays: 0, remindedAt: 0 };
}

/** Wrong or missing entry: re-prompt up to MAX_TRIES times, then end the call. */
function wrong(t: Turn, st: State, reprompt: () => void) {
  st.attempts += 1;
  if (st.attempts > MAX_TRIES) {
    t.p(st.hadPrizes ? "P27" : "P26", { site: site() });
    t.hangup = true;
    st.step = "ended";
    return;
  }
  reprompt();
}

function promptMenu(t: Turn, st: State) {
  t.p("P21");
  t.gather = DIGIT;
  st.step = "menu";
  st.attempts = 0;
}

function promptAgain(t: Turn, st: State) {
  t.gather = DIGIT;
  st.step = "again";
  st.attempts = 0;
}

/** Claims a list of prizes on the call: credits first, then one bank entry for all cash. */
async function startClaims(t: Turn, st: State, prizes: Prize[], phone: string) {
  const credits = prizes.filter((p) => p.type !== "CASH");
  const cash = prizes.filter((p) => p.type === "CASH");
  for (const p of credits) {
    const r = await creditPrize(p.id, "CALL", st.sandbox);
    if (r.ok) t.say.push(`Done! ${prizeText(p)} has been added to this line.`);
    else t.p("P51");
  }
  if (cash.length) {
    st.cashBatch = cash.map((p) => p.id);
    st.verifyTries = 0;
    t.p("P40", { banks: bankMenuText(t.s) });
    t.gather = DIGIT;
    st.step = "bank";
    st.attempts = 0;
    return;
  }
  st.hadPrizes = (await claimablePrizes(phone, st.sandbox)).length > 0;
  if (st.afterClaim === "again") {
    t.p("P52");
    promptAgain(t, st);
  } else {
    t.p("P20");
    promptMenu(t, st);
  }
}

async function countCall(t: Turn, st: State, call: { id: string; phone: string; network: string }) {
  st.counted = true;
  const s = t.s;
  if (st.sandbox) return;
  const day = lagosDay(new Date(), s.lucky.resetHour);
  const row = await prisma.dayCounter.upsert({ where: { day }, create: { day, count: 1 }, update: { count: { increment: 1 } } });
  await prisma.call.update({ where: { id: call.id }, data: { dayCount: row.count } });
  const milestone = luckyMilestoneFor(row.count, s.lucky.milestones);
  if (!milestone) return;
  if (s.lucky.onePerNumberPerDay && (await prisma.luckyAward.count({ where: { day, phone: call.phone } }))) return;
  const amount = s.lucky.amountsKobo[String(milestone)] ?? Math.min(...s.airtimeAmountsKobo);
  try {
    const award = await prisma.luckyAward.create({ data: { day, milestone, phone: call.phone } });
    const prize = await createPrize({ phone: call.phone, type: "AIRTIME", amountKobo: amount, network: call.network as Prize["network"], source: "LUCKY", luckyMilestone: milestone });
    await prisma.luckyAward.update({ where: { id: award.id }, data: { prizeId: prize.id } });
    await creditPrize(prize.id, "CALL");
    t.p("P02", { milestone: ordinal(milestone), amount: spokenNaira(amount) });
  } catch {
    // Someone else took this milestone in a race — no award, no message.
  }
}

async function evaluatePlay(t: Turn, st: State, call: { id: string; phone: string; network: string }) {
  const game = st.game!;
  const picks = st.picks;
  const draw = await currentDraw();
  const drawn = st.sandbox && st.drawOverride ? st.drawOverride : draw.number;
  const won = isWin(picks, drawn);
  st.plays += 1;
  const play = await prisma.play.create({ data: { callId: call.id, phone: call.phone, game, picks, drawMinute: draw.minute, won, sandbox: st.sandbox } });
  t.p("P30", { numbers: picks.join(", ") });
  st.picks = [];
  if (!won) {
    t.p("P31");
    promptAgain(t, st);
    return;
  }
  const s = t.s;
  const decision = decidePrize({
    game: s.games[String(game) as "3" | "4" | "5"],
    settings: s,
    network: call.network,
    budgetLeftKobo: st.sandbox ? Number.MAX_SAFE_INTEGER : await budgetLeftKobo(),
    rng: (max) => randomInt(0, Math.max(1, max)),
  });
  const prize = await createPrize({
    phone: call.phone,
    type: decision.type,
    amountKobo: decision.amountKobo,
    dataBundle: decision.dataBundle,
    network: call.network as Prize["network"],
    playId: play.id,
    sandbox: st.sandbox,
  });
  t.p("P32", { prize: prizeText(prize) });
  st.afterClaim = "again";
  if (prize.type === "CASH") {
    await startClaims(t, st, [prize], call.phone);
  } else {
    const r = await creditPrize(prize.id, "CALL", st.sandbox);
    if (r.ok) t.p("P50", { prize: prizeText(prize) });
    else t.p("P51").p("P52");
    promptAgain(t, st);
  }
}

async function confirmAccount(t: Turn, st: State, call: { phone: string }) {
  const resolved = await resolveAccount(st.bankKey!, st.account!, st.sandbox);
  if (!resolved.ok) {
    st.verifyTries += 1;
    if (st.verifyTries > MAX_TRIES) {
      t.p("P11", { hours: 12, site: site() });
      t.hangup = true;
      st.step = "ended";
      return;
    }
    t.p("P44").p("P40", { banks: bankMenuText(t.s) });
    t.gather = DIGIT;
    st.step = "bank";
    st.attempts = 0;
    return;
  }
  const batch = await prisma.prize.findMany({ where: { id: { in: st.cashBatch } } });
  const total = batch.reduce((n, p) => n + p.amountKobo, 0);
  t.p("P43", { amount: spokenNaira(total), name: resolved.value.accountName });
  const r = await payCash(st.cashBatch, { ...resolved.value, account: st.account! }, "CALL", st.sandbox);
  st.cashBatch = [];
  st.account = undefined;
  st.hadPrizes = (await claimablePrizes(call.phone, st.sandbox)).length > 0;
  if (r.failed) {
    t.p("P46", { site: site() });
  } else if (st.afterClaim === "again") {
    t.p("P45");
    promptAgain(t, st);
    return;
  } else {
    t.say.push("Done! Your money has been sent.");
  }
  if (st.afterClaim === "again") {
    t.p("P52");
    promptAgain(t, st);
  } else {
    t.p("P20");
    promptMenu(t, st);
  }
}

export async function handleIvr(ev: IvrEvent): Promise<IvrReply> {
  const s = await getSettings();
  const t = new Turn(s);
  const phone = normalizePhone(ev.from);
  if (!phone) return { callId: null, say: [render(s.prompts.P61)], gather: null, hangup: true };

  // ── start ───────────────────────────────────────────────
  if (ev.event === "start") {
    await ensureDrawsAhead();
    const network = detectNetwork(phone);
    const caller = await prisma.caller.upsert({ where: { phone }, create: { phone, network, lastCallAt: new Date() }, update: { lastCallAt: new Date(), network } });
    const st = initialState(!!ev.sandbox, ev.drawOverride);
    const call = await prisma.call.upsert({
      where: { provider_externalId: { provider: ev.provider, externalId: ev.externalId } },
      create: { provider: ev.provider, externalId: ev.externalId, phone, network, state: st },
      update: {},
    });
    if (caller.blacklisted) {
      t.p("P03");
      t.hangup = true;
      await save(call.id, { ...st, step: "ended" }, t, null, "blacklisted");
      return { callId: call.id, say: t.say, gather: null, hangup: true };
    }
    t.p("P01", { rate: rateText(s) });
    const waiting = await claimablePrizes(phone, st.sandbox);
    if (waiting.length) {
      st.hadPrizes = true;
      st.afterClaim = "menu";
      const list = waiting.map(prizeText).join(", and ");
      t.p("P10", { count: waiting.length === 1 ? "1 prize" : `${waiting.length} prizes`, list, them: waiting.length === 1 ? "it" : "them" });
      await startClaims(t, st, waiting, phone);
    } else {
      t.p("P20");
      promptMenu(t, st);
    }
    await save(call.id, st, t, null);
    return { callId: call.id, say: t.say, gather: t.gather, hangup: t.hangup };
  }

  const call = await prisma.call.findUnique({ where: { provider_externalId: { provider: ev.provider, externalId: ev.externalId } } });
  if (!call) return { callId: null, say: [render(s.prompts.P61)], gather: null, hangup: true };
  const st = call.state as unknown as State;

  // ── end (hang-up, airtime ran out, network drop) ────────
  if (ev.event === "end") {
    const duration = ev.durationSec ?? Math.round((Date.now() - call.startedAt.getTime()) / 1000);
    await prisma.call.update({
      where: { id: call.id },
      data: { endedAt: new Date(), durationSec: duration, billedMinutes: Math.max(1, Math.ceil(duration / 60)), endReason: call.endReason ?? "caller hung up", state: { ...st, step: "ended" } },
    });
    return { callId: call.id, say: [], gather: null, hangup: true };
  }

  if (st.step === "ended") return { callId: call.id, say: [], gather: null, hangup: true };

  // The first keypress means the caller stayed past the welcome: count them now (anti-dialler rule).
  if (!st.counted) await countCall(t, st, call);

  // Optional responsible-play reminder on long calls.
  if (s.responsiblePlay.reminders) {
    const mins = Math.floor((Date.now() - call.startedAt.getTime()) / 60_000);
    if (mins >= s.responsiblePlay.everyMinutes && mins - st.remindedAt >= s.responsiblePlay.everyMinutes) {
      st.remindedAt = mins;
      t.p("P60", { minutes: mins, rate: rateText(s) });
    }
  }

  const input = ev.event === "timeout" ? "" : (ev.digits ?? "").trim();

  try {
    switch (st.step) {
      case "menu": {
        const game = { "1": 3, "2": 4, "3": 5 }[input];
        if (game && s.games[String(game) as "3" | "4" | "5"]?.enabled) {
          st.game = game;
          st.picks = [];
          st.attempts = 0;
          t.p("P22", { n: game });
          t.gather = NUMBER;
          st.step = "pick";
        } else {
          wrong(t, st, () => {
            t.p("P21X").p("P21");
            t.gather = DIGIT;
          });
        }
        break;
      }
      case "pick": {
        const n = /^\d{1,3}$/.test(input) ? Number(input) : NaN;
        if (!Number.isInteger(n) || n < 1 || n > 100) {
          wrong(t, st, () => {
            t.p("P25");
            t.gather = NUMBER;
          });
        } else if (st.picks.includes(n)) {
          wrong(t, st, () => {
            t.p("P24", { number: n });
            t.gather = NUMBER;
          });
        } else {
          st.picks.push(n);
          st.attempts = 0;
          if (st.picks.length < st.game!) {
            t.p("P23", { number: n, next: st.picks.length + 1 });
            t.gather = NUMBER;
          } else {
            await evaluatePlay(t, st, call);
          }
        }
        break;
      }
      case "again": {
        if (input === "1") {
          promptMenu(t, st);
        } else {
          wrong(t, st, () => {
            t.p("P52");
            t.gather = DIGIT;
          });
          if (isEnded(st)) t.say = ["Thank you for playing Call and Win. Goodbye."];
        }
        break;
      }
      case "bank": {
        if (input === "4") {
          // Key 4 is not assigned and does nothing (PRD 5.6).
          t.gather = DIGIT;
        } else if (s.banks.some((b) => b.key === input) || input === "5") {
          st.bankKey = input;
          st.attempts = 0;
          t.p("P41");
          t.gather = ACCOUNT;
          st.step = "account";
        } else {
          wrong(t, st, () => {
            t.p("P21X").p("P40", { banks: bankMenuText(s) });
            t.gather = DIGIT;
          });
          if (isEnded(st)) {
            t.say = [render(s.prompts.P11, { hours: 12, site: site() })];
          }
        }
        break;
      }
      case "account": {
        if (/^\d{10}$/.test(input)) {
          st.account = input;
          st.attempts = 0;
          t.p("P42");
          t.gather = ACCOUNT;
          st.step = "confirm";
        } else {
          wrong(t, st, () => {
            t.p("P41");
            t.gather = ACCOUNT;
          });
          if (isEnded(st)) t.say = [render(s.prompts.P11, { hours: 12, site: site() })];
        }
        break;
      }
      case "confirm": {
        if (input === st.account) {
          st.attempts = 0;
          await confirmAccount(t, st, call);
        } else {
          wrong(t, st, () => {
            t.p("P42X").p("P41");
            t.gather = ACCOUNT;
            st.step = "account";
          });
          if (isEnded(st)) t.say = [render(s.prompts.P11, { hours: 12, site: site() })];
        }
        break;
      }
    }
  } catch (e) {
    console.error("[ivr]", call.id, e);
    t.say = [render(s.prompts.P61)];
    t.gather = null;
    t.hangup = true;
    st.step = "ended";
    await save(call.id, st, t, ev.digits ?? null, "system error");
    return { callId: call.id, say: t.say, gather: null, hangup: true };
  }

  if (t.hangup) st.step = "ended";
  await save(call.id, st, t, ev.event === "timeout" ? "(no input)" : (ev.digits ?? ""), t.hangup ? "ended by IVR" : undefined);
  return { callId: call.id, say: t.say, gather: t.hangup ? null : t.gather, hangup: t.hangup };
}

async function save(callId: string, st: State, t: Turn, input: string | null, endReason?: string) {
  const call = await prisma.call.findUnique({ where: { id: callId }, select: { transcript: true } });
  const log = Array.isArray(call?.transcript) ? (call!.transcript as unknown[]) : [];
  const at = new Date().toISOString();
  if (input !== null) log.push({ who: "caller", text: input, at });
  for (const line of t.say) log.push({ who: "ivr", text: line, at });
  await prisma.call.update({
    where: { id: callId },
    data: {
      state: st,
      transcript: log.slice(-400) as object[],
      ...(endReason ? { endReason } : {}),
      ...(t.hangup ? { endedAt: new Date() } : {}),
    },
  });
}
