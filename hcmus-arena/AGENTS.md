# Codex handoff: HCMUS-DoiTuongThuy rửa hận

## Goal & scope
First deploy a working small-data MVP. Do not start scraping, bulk import, LLM classification or EDA until the owner explicitly requests the next phase. Preserve the frontend and user decisions below. Read README.md and docs/IMPLEMENTATION.md first.

## Non-negotiable product decisions
- Exact site name: `HCMUS-DoiTuongThuy rửa hận`. Three members in order: Nhân, Hiếu, Đức. English UI/buttons. No fabricated real CF handles.
- Virtual rating independent of CF rating; initial value 0. Both daily metrics must be line charts. Count unique AC problems since first authenticated login, never reset at logout; use Asia/Ho_Chi_Minh.
- Open in Codeforces links for every problem and contest, including random result, active virtual, and events. New tab, safe rel attributes. Link is not registration.
- Notifications automatically appear on login and during use, unread per recipient. Keep bell and activity history. No white star sparkles. Keep subtle brushed metal, gradient sweep, dark Ruby Steel and light Pearl Silver, toggle motion.
- Do not present fake data as real. All demo UI must be labeled. Keep demo state separate from actual users.

## Original handoff priorities
For the implemented Phase 01–05, follow README.md and docs/MVP.md for current build, test and deployment commands. The steps below describe the initial demo handoff.
1. Run `npm test`, `npm run dev`, verify in a browser (desktop/mobile), deploy public folder to Vercel. No build dependencies required. Keep current design. Do not turn on real data writes yet.
2. In a fresh Supabase dev project, apply migration and seed; check RLS as anonymous, each member, unrelated authenticated user, and trusted server. Check public views with publishable key. Fix any SQL issues before production. Optional public catalog adapter exists; verify its success/fallback modes. Do not copy secret keys to public config or repo.
3. If asked to implement live MVP: create/invite 3 auth users server-side, link them to pre-created member rows, set tracking_started_at on first authenticated login with a transactional, idempotent server function. Verify CF handles before syncing. Remove demo identity selector and simulated events from production UI. Use real authentication and a service-side storage adapter; do not trust member IDs or rating from browser.
4. Implement real sync/notifications with tests; then contest/rating engine; leave EDA/crawler/classifier deferred. Use separate staging and prod. Record any changed behavior and migration changes.

## Architecture freedom
MVP is dependency-free static JavaScript to enable immediate deployment. You may migrate to Next.js/TypeScript for server routes later if beneficial, but preserve layout/animations, access controls, semantics and all 7 pages. Do not create a public service-role proxy. Vercel is frontend/serverless, Supabase is Postgres/Auth/Realtime. Check actual limits/current CF API. Long-running crawler is a separate offline worker when requested.

## Tests & review
Add real-browser localhost and Vercel tests; test migration against Supabase Postgres; verify no cross-team data/read access, no client mutation of submissions/rating, no duplicate AC or event, no incorrect participant type, and safe retry/concurrency. Do not delete or reset production data to fix a migration. Use a forward migration. Never commit secrets. Report what was tested and what was not.
