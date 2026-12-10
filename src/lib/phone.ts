import type { Network } from "@prisma/client";

/** Normalises Nigerian numbers to +234XXXXXXXXXX, or null if it doesn't look valid. */
export function normalizePhone(input: string): string | null {
  const digits = (input ?? "").replace(/[^\d+]/g, "");
  let d = digits.startsWith("+") ? digits.slice(1) : digits;
  if (d.startsWith("234")) d = d.slice(3);
  if (d.startsWith("0")) d = d.slice(1);
  if (!/^[789]\d{9}$/.test(d)) return null;
  return `+234${d}`;
}

/** 0803 ••• 4412 */
export function maskPhone(phone: string): string {
  const local = "0" + phone.replace(/^\+234/, "");
  return `${local.slice(0, 4)} ••• ${local.slice(-4)}`;
}

/** Local form, e.g. 0803 456 4412(what gateways usually want). */
export function localPhone(phone: string): string {
  return "0" + phone.replace(/^\+234/, "");
}

// Number prefixes per network. Ported numbers won't match; the gateway's lookup wins when available.
const PREFIXES: Record<Exclude<Network, "UNKNOWN">, string[]> = {
  MTN: ["0803", "0806", "0703", "0706", "0813", "0816", "0810", "0814", "0903", "0906", "0913", "0916", "0704", "07025", "07026"],
  AIRTEL: ["0802", "0808", "0708", "0812", "0701", "0902", "0901", "0904", "0907", "0912", "0911"],
  GLO: ["0805", "0807", "0705", "0815", "0811", "0905", "0915"],
  NINE_MOBILE: ["0809", "0818", "0817", "0909", "0908"],
};

export function detectNetwork(phone: string): Network {
  const local = localPhone(phone);
  // Longest prefix first (07025 before 0702…).
  let best: { net: Network; len: number } = { net: "UNKNOWN", len: 0 };
  for (const [net, list] of Object.entries(PREFIXES) as [Network, string[]][]) {
    for (const p of list) if (local.startsWith(p) && p.length > best.len) best = { net, len: p.length };
  }
  return best.net;
}

export const NETWORK_LABEL: Record<Network, string> = {
  MTN: "MTN",
  AIRTEL: "Airtel",
  GLO: "Glo",
  NINE_MOBILE: "9mobile",
  UNKNOWN: "Unknown",
};
