/** Time helpers. Draws are per UTC minute; "days" (lucky counter, budgets) are Lagos days (UTC+1, no DST). */
const LAGOS_OFFSET_MS = 60 * 60 * 1000;

export function minuteStart(d = new Date()): Date {
  const t = new Date(d);
  t.setUTCSeconds(0, 0);
  return t;
}

export function addMinutes(d: Date, n: number): Date {
  return new Date(d.getTime() + n * 60_000);
}

/** YYYY-MM-DD in Lagos time. `resetHour` shifts the day boundary (e.g. 0 = midnight). */
export function lagosDay(d = new Date(), resetHour = 0): string {
  const shifted = new Date(d.getTime() + LAGOS_OFFSET_MS - resetHour * 3_600_000);
  return shifted.toISOString().slice(0, 10);
}

/** Start of the current Lagos day, as a UTC Date. */
export function lagosDayStart(d = new Date(), resetHour = 0): Date {
  const day = lagosDay(d, resetHour);
  return new Date(Date.parse(`${day}T00:00:00Z`) - LAGOS_OFFSET_MS + resetHour * 3_600_000);
}

export function fmtLagosTime(d: Date): string {
  return d.toLocaleTimeString("en-NG", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" });
}

export function hoursLeft(until: Date, now = new Date()): string {
  const ms = Math.max(0, until.getTime() - now.getTime());
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `${h} h ${m} m` : `${m} m`;
}
