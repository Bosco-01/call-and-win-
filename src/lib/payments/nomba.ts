import "server-only";
import type { Gateway, Result } from "./types";

/**
 * Nomba gateway (token flow as proven on Navo / Legal Tips / ContentVoice checkout).
 * The transfer, account-lookup and bill endpoints below follow Nomba's public API naming but have
 * NOT been exercised against a live account yet — confirm paths and payloads with Nomba before launch
 * (they're overridable with NOMBA_PATH_* env vars). Nomba only accepts allow-listed server IPs.
 */
const base = () => {
  const b = process.env.NOMBA_BASE_URL || "https://api.nomba.com/v1/";
  return b.endsWith("/") ? b : b + "/";
};
const path = (name: string, fallback: string) => process.env[`NOMBA_PATH_${name}`] || fallback;

export const nombaConfigured = () => !!(process.env.NOMBA_ACCOUNT_ID && process.env.NOMBA_CLIENT_ID && process.env.NOMBA_PRIVATE_KEY);

let cached: { token: string; expiresAt: number } | null = null;

async function token() {
  if (cached && cached.expiresAt - Date.now() > 60_000) return cached.token;
  const res = await fetch(`${base()}auth/token/issue`, {
    method: "POST",
    headers: { accountId: process.env.NOMBA_ACCOUNT_ID!, "Content-Type": "application/json" },
    body: JSON.stringify({ grant_type: "client_credentials", client_id: process.env.NOMBA_CLIENT_ID, client_secret: process.env.NOMBA_PRIVATE_KEY }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({})))?.data;
  if (!res.ok || !data?.access_token) throw new Error(`Nomba token ${res.status}`);
  cached = { token: data.access_token, expiresAt: new Date(data.expiresAt).getTime() };
  return cached.token;
}

async function call<T>(p: string, body: unknown, pick: (data: any) => T): Promise<Result<T>> {
  try {
    const res = await fetch(base() + p, {
      method: "POST",
      headers: { accountId: process.env.NOMBA_ACCOUNT_ID!, Authorization: `Bearer ${await token()}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25_000),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || (json?.code && String(json.code) !== "00")) {
      return { ok: false, error: json?.description || json?.message || `HTTP ${res.status}`, retryable: res.status >= 500 || res.status === 429, raw: json };
    }
    return { ok: true, value: pick(json?.data ?? {}), raw: json };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Network error", retryable: true };
  }
}

const NETWORK_CODE: Record<string, string> = { MTN: "MTN", AIRTEL: "AIRTEL", GLO: "GLO", NINE_MOBILE: "9MOBILE" };
const local = (phone: string) => "0" + phone.replace(/^\+234/, "");

export const nombaGateway: Gateway = {
  id: "nomba",
  lookupAccount: (bankCode, account) =>
    call(path("LOOKUP", "transfers/bank/lookup"), { accountNumber: account, bankCode }, (d) => ({ name: String(d.accountName ?? "").toUpperCase() })),
  transfer: ({ amountKobo, bankCode, account, accountName, reference, narration }) =>
    call(
      path("TRANSFER", "transfers/bank"),
      { amount: amountKobo / 100, accountNumber: account, accountName, bankCode, merchantTxRef: reference, senderName: "Call & Win", narration },
      (d) => ({ providerRef: d.id ?? d.reference }),
    ),
  airtime: ({ amountKobo, phone, network, reference }) =>
    call(path("AIRTIME", "bill/topup"), { amount: amountKobo / 100, phoneNumber: local(phone), network: NETWORK_CODE[network] ?? network, merchantTxRef: reference }, (d) => ({ providerRef: d.id })),
  data: ({ amountKobo, phone, network, reference, bundle }) =>
    call(path("DATA", "bill/data"), { amount: amountKobo / 100, phoneNumber: local(phone), network: NETWORK_CODE[network] ?? network, merchantTxRef: reference, plan: bundle }, (d) => ({ providerRef: d.id })),
};
