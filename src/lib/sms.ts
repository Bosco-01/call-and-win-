import "server-only";

/**
 * SMS via Lenhub (same provider and endpoint as BuzzyCash / ContentVoice: POST {base}/sendsms/api).
 * The website claim code is the ONLY message Call & Win ever sends (PRD 6.7).
 * Without keys (dev), the message is printed to the server log.
 */
const base = () => (process.env.LENHUB_API_BASE ?? "").replace(/\/+$/, "");
export const smsConfigured = () => !!(base() && process.env.LENHUB_CLIENT_ID && process.env.LENHUB_API_KEY && process.env.LENHUB_SMS_SENDER_ID);

export async function sendSms(phone: string, message: string) {
  if (!smsConfigured()) {
    if (process.env.NODE_ENV === "production") throw new Error("SMS is not configured");
    console.log(`[sms:dev] to=${phone} ${message}`);
    return;
  }
  const res = await fetch(`${base()}/sendsms/api`, {
    method: "POST",
    headers: { accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${process.env.LENHUB_API_KEY}` },
    body: JSON.stringify({
      client_id: process.env.LENHUB_CLIENT_ID,
      receiver_number: phone.replace(/^\+/, ""),
      message,
      sender_id: process.env.LENHUB_SMS_SENDER_ID,
      types: "2",
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Lenhub SMS failed (${res.status})`);
}
