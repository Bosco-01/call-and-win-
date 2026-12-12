import "server-only";
import { getSettings, naira } from "./settings";

/**
 * Public-facing details that come from the environment (not the admin), since they are
 * legal/brand facts rather than game tuning. Placeholders stay visible until set.
 */
/** The Call & Win line. DIAL_NUMBER overrides it; the old "20 2020" placeholder from early setups is ignored. */
const DIAL = "07001347777";

/** 07001347777 → "0700 134 7777"; anything else is shown as given. */
const showNumber = (n: string) => (/^0\d{10}$/.test(n) ? `${n.slice(0, 4)} ${n.slice(4, 7)} ${n.slice(7)}` : n);

export function siteInfo() {
  const env = process.env.DIAL_NUMBER?.trim();
  const raw = env && env.replace(/\s/g, "") !== "202020" ? env : DIAL;
  const digits = raw.replace(/[^\d+*#]/g, "");
  return {
    dial: showNumber(digits),
    tel: `tel:${digits}`,
    supportEmail: process.env.SUPPORT_EMAIL ?? "support@callandwin.ng",
    supportPhone: process.env.SUPPORT_PHONE ?? "",
    supportHours: process.env.SUPPORT_HOURS ?? "Every day, 8 AM – 10 PM",
    licence: process.env.LICENCE_NUMBER ?? "",
    operator: process.env.OPERATOR_NAME ?? "Maekandex Communications Limited",
    social: {
      tiktok: process.env.SOCIAL_TIKTOK ?? "",
      instagram: process.env.SOCIAL_INSTAGRAM ?? "",
      facebook: process.env.SOCIAL_FACEBOOK ?? "",
    },
  };
}

/** "₦50 per minute" or "the standard network rate" when no rate is set yet. */
export async function rateText() {
  const s = await getSettings();
  return s.billing.rateKobo > 0 ? `${naira(s.billing.rateKobo)} per minute` : "your network's standard rate";
}
