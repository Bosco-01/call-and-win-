# Call & Win

A phone-keypad lottery run over IVR. Callers pick 3, 4 or 5 numbers from 1–100 and are checked against a sealed draw that changes every minute. Prizes are cash (up to ₦100,000) paid to a bank account the caller confirms on the call, or airtime/data credited to their line. Unclaimed prizes wait 12 hours and can also be claimed on the website with an SMS code. The 100th, 200th and 500th callers each day win bonus airtime.

This repo is one Next.js app: the IVR webhook, the public website, the claim flow and the admin console.

## Stack

- Next.js 16 (App Router), React 19, plain CSS (the "Lucky Hour" design system in `src/app/lh.css`)
- Postgres via Prisma 6 (schema `callandwin`)
- Payments: Nomba (bank name check, transfer, airtime, data), with a mock for development
- SMS: Lenhub (only for the website claim code)

## Run locally

```bash
cp .env.example .env        # fill in DATABASE_URL and the secrets
npm install
npm run db:deploy           # apply migrations
npm run db:seed             # first super admin (add -- --demo for ops/finance/support logins)
npm run dev                 # http://localhost:3006
```

- Admin: `/admin` (sign in with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`)
- **Call simulator:** `/admin/simulator` runs the real call script and game engine in sandbox mode. No money moves and nothing counts in live stats. Fix the draw number to force a win.
- Mock payment test accounts: an account number ending `0000` fails the name check, `9999` fails the transfer; a phone ending `0000` fails airtime/data credits.
- Without Lenhub keys, the claim SMS is printed to the server log.

Tests: `npm test` runs the prize-engine unit tests.

## How it works

| Part | Where |
|---|---|
| IVR state machine (menu → picks → result → bank → account → confirm) | `src/lib/ivr/engine.ts` |
| Call script (editable in admin) | `src/lib/ivr/prompts.ts` |
| Sealed per-minute draws (commit–reveal) | `src/lib/draws.ts` |
| Win check, prize type and amount, lucky callers | `src/lib/prize-engine.ts` (pure, tested) |
| Paying, crediting, retries, daily pool | `src/lib/game.ts` |
| Payment gateway (Nomba / mock) | `src/lib/payments/` |
| Background jobs (seal draws, expire prizes, retry payouts, fraud flags) | `src/lib/jobs.ts` |
| Admin-editable settings and defaults | `src/lib/settings.ts` |

**Fairness:** each minute's number and a random secret are generated up to 3 hours ahead. Only `sha256("<minute ISO>:<number>:<secret>")` is public until the minute ends; then the number and secret are revealed. `/fairness` lets anyone check a draw, and the hash is recomputed in their browser.

**Odds and money:** the chance of a win is picks/100 and never changes. The daily pool (plus an optional share of call revenue) caps prize *amounts*, never odds; an empty pool still pays the smallest airtime prize. A prize is locked atomically before paying, so the call and the website can never pay it twice.

## IVR integration (InterVas)

POST every call event to:

```
https://<site>/api/ivr/intervas        header x-ivr-key: $IVR_WEBHOOK_SECRET
{ "sessionId": "...", "msisdn": "0803...", "event": "start|input|timeout|end", "dtmf": "12", "duration": 63 }
```

The reply says what to play and what input to collect:

```json
{ "callId": "...", "say": ["..."], "gather": { "type": "number", "finishOnKey": "#", "maxDigits": 3, "timeoutSec": 8 }, "hangup": false }
```

`gather.type` is `digit` (one key, no #) or `number` (digits ending with #). The field names follow a generic shape until InterVas shares their API docs; the mapping lives in `src/app/api/ivr/[provider]/route.ts`.

## Deploy

**Docker / Coolify (recommended):** build the `Dockerfile`. It runs `prisma migrate deploy` on start and serves on port 3000. Set the variables from `.env.example`, then add a scheduled task every minute:

```bash
curl -fsS "https://<site>/api/cron/tick?key=$CRON_SECRET"
```

Nomba only accepts calls from allow-listed server IPs, so give them the server's outbound IP.

**Vercel** also works. Connect a Postgres database first (Storage → Neon, or set `DATABASE_URL`) and add the variables from `.env.example`, including `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD`. Vercel runs `npm run vercel-build`, which applies migrations, creates the first admin and builds; it stops with a clear message if no database is connected. For the every-minute job, use a Vercel Cron on the Pro plan (Hobby allows only daily) with `Authorization: Bearer $CRON_SECRET`, or any external cron that calls the URL above.

## Before launch

- InterVas: API docs, short code, and per-minute billing rate (set the rate in Admin → Settings → Billing)
- Nomba: confirm endpoint paths (override with `NOMBA_PATH_*`), allow-list the server IP, fund the wallet
- Lenhub SMS keys and sender ID
- Licence number, operator details and legal review of `/terms` and `/privacy`
- Change the seeded admin password; `ENCRYPTION_KEY` must never change once live
