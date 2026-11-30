import "server-only";
import { mockGateway } from "./mock";
import { nombaConfigured, nombaGateway } from "./nomba";
import type { Gateway } from "./types";

/** PAYMENTS_PROVIDER=mock|nomba (default: nomba when its keys exist, else mock). Sandbox calls always use mock. */
export function gateway(sandbox = false): Gateway {
  if (sandbox) return mockGateway;
  const want = process.env.PAYMENTS_PROVIDER;
  if (want === "mock") return mockGateway;
  if (want === "nomba" || nombaConfigured()) return nombaGateway;
  return mockGateway;
}

/** Nigerian banks with 3-digit CBN codes, used to find the bank for "other banks" from the account number. */
export const OTHER_BANKS: { name: string; code: string }[] = [
  { name: "Access Bank", code: "044" },
  { name: "GTBank", code: "058" },
  { name: "Zenith Bank", code: "057" },
  { name: "First Bank", code: "011" },
  { name: "UBA", code: "033" },
  { name: "Fidelity Bank", code: "070" },
  { name: "FCMB", code: "214" },
  { name: "Union Bank", code: "032" },
  { name: "Sterling Bank", code: "232" },
  { name: "Wema Bank", code: "035" },
  { name: "Stanbic IBTC", code: "221" },
  { name: "Ecobank", code: "050" },
  { name: "Polaris Bank", code: "076" },
  { name: "Keystone Bank", code: "082" },
  { name: "Unity Bank", code: "215" },
];

/** CBN NUBAN check digit for a 3-digit bank code + 10-digit account. */
export function nubanValid(bankCode: string, account: string) {
  if (!/^\d{3}$/.test(bankCode) || !/^\d{10}$/.test(account)) return false;
  const digits = (bankCode + account.slice(0, 9)).split("").map(Number);
  const weights = [3, 7, 3, 3, 7, 3, 3, 7, 3, 3, 7, 3];
  const sum = digits.reduce((s, d, i) => s + d * weights[i], 0);
  const check = (10 - (sum % 10)) % 10;
  return check === Number(account[9]);
}

/** Banks an account number could belong to (by check digit), most common first. */
export function candidateBanks(account: string) {
  return OTHER_BANKS.filter((b) => nubanValid(b.code, account));
}
