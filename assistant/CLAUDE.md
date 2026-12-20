# העוזר האישי (assistant-stage2)

Personal assistant PWA for one user: tasks, workouts, routines, jobs/clients, gear lists, performance stats, push reminders, iCal feed, and an AI "secretaries" chat.

## Owner
Non-technical. Answer in simple, short Hebrew, one step at a time. Ask before any big change or delete.

## Stack
- Next.js 14 (app router) in this folder (`assistant/`). UI is one client file: `app/page.tsx`.
- Supabase (Postgres) via service-role key in `lib/db.ts`. Schema: `supabase/schema.sql` (applied 2026-12-20; `job_finance` view created with `security_invoker = true`). Don't re-apply it.
- Web push via `web-push` (`lib/push.ts`, VAPID set lazily on first send).
- Chat: `@anthropic-ai/sdk` in `app/api/secretaries/chat/route.ts`.

## Deploys
- Push to `main` -> Vercel project `assistant-stage2` (team `tohar-siani`) builds production automatically. Root directory: `assistant`.
- GitHub Actions `.github/workflows/build-check.yml` runs `next build` with placeholder env on every push/PR.

## Env vars (names only, Production, set in Vercel)
SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, APP_PIN_HASH (sha256 hex of the PIN), SESSION_SECRET, CRON_SECRET, CALENDAR_FEED_TOKEN, VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, NEXT_PUBLIC_VAPID_PUBLIC_KEY, ANTHROPIC_API_KEY (not set yet: chat won't answer until it is, with API credit). APP_TZ optional (default Asia/Jerusalem).
Never print or commit values. Old misnamed vars PUBLICKEY, PRIVATEKEY, ADD_PIN_HASH are unused.

## Scheduling
Vercel Hobby cron runs `/api/cron/tick` once a day only. A cron-job.org job calls it every 5 minutes with header `Authorization: Bearer <CRON_SECRET>`.

## Calendar
`/api/calendar/feed?token=...` is a one-way iCal feed (app -> phone calendar). Link is copied from the app's Settings screen.
