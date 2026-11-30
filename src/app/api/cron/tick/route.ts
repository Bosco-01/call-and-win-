import { tick } from "@/lib/jobs";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Background tick — run every minute (Coolify scheduled task, or any cron):
 *   curl -fsS "https://<site>/api/cron/tick?key=$CRON_SECRET"
 * Also accepts "Authorization: Bearer $CRON_SECRET" (Vercel Cron style).
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const key = new URL(req.url).searchParams.get("key") ?? req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!secret || key !== secret) return new Response("Forbidden", { status: 403 });
  return Response.json(await tick());
}
