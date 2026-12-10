import "server-only";
import { getSettings, naira } from "./settings";

/**
 * Public-facing details that come from the environment (not the admin), since they are
 * legal/brand facts rather than game tuning. Placeholders stay visible until set.
 */
export function siteInfo() {
  const dial = process.env.DIAL_NUMBER ?? "07001347777";
  return {
    dial,
    tel: `tel:${dial.replace(/[^\d+*#]/g, "")}`,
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
