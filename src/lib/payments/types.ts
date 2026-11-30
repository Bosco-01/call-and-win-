export type Result<T> = { ok: true; value: T; raw?: unknown } | { ok: false; error: string; retryable: boolean; raw?: unknown };

export interface Gateway {
  id: "mock" | "nomba";
  /** Account name for an account number at a bank (bank-name check). */
  lookupAccount(bankCode: string, account: string): Promise<Result<{ name: string }>>;
  transfer(input: { amountKobo: number; bankCode: string; account: string; accountName: string; reference: string; narration: string }): Promise<Result<{ providerRef?: string }>>;
  airtime(input: { amountKobo: number; phone: string; network: string; reference: string }): Promise<Result<{ providerRef?: string }>>;
  data(input: { amountKobo: number; bundle: string; phone: string; network: string; reference: string }): Promise<Result<{ providerRef?: string }>>;
}
