import type { Gateway } from "./types";

/**
 * Sandbox gateway: no money moves. Test hooks so every failure path can be exercised:
 *  - account ending 0000 → name check fails
 *  - account ending 9999 → transfer fails (retryable)
 *  - phone ending 0000   → airtime/data credit fails (retryable)
 */
const NAMES = ["CHINEDU OKAFOR", "AMINA BELLO", "FATIMA YUSUF", "TUNDE ADEYEMI", "IFEOMA NWOSU"];

export const mockGateway: Gateway = {
  id: "mock",
  async lookupAccount(_bank, account) {
    if (!/^\d{10}$/.test(account)) return { ok: false, error: "Invalid account number", retryable: false };
    if (account.endsWith("0000")) return { ok: false, error: "Account not found at this bank", retryable: false };
    return { ok: true, value: { name: NAMES[Number(account.slice(-1)) % NAMES.length] } };
  },
  async transfer({ account }) {
    if (account.endsWith("9999")) return { ok: false, error: "Gateway timeout (sandbox)", retryable: true };
    return { ok: true, value: { providerRef: `MOCK-${Date.now()}` } };
  },
  async airtime({ phone }) {
    if (phone.endsWith("0000")) return { ok: false, error: "Top-up failed (sandbox)", retryable: true };
    return { ok: true, value: { providerRef: `MOCK-${Date.now()}` } };
  },
  async data({ phone }) {
    if (phone.endsWith("0000")) return { ok: false, error: "Data bundle failed (sandbox)", retryable: true };
    return { ok: true, value: { providerRef: `MOCK-${Date.now()}` } };
  },
};
