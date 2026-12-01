# Implementation specification · Metallic Edition MVP

## Phase 01–05

The original handoff used phases 0–4, including later research and rating work. The current delivery uses the owner's five MVP milestones. The implementation record and verification results are in [MVP.md](MVP.md).

| Phase | Implementation |
|---|---|
| 01 | Model and HTTP Chromium baseline, demo persistence, original seven screens and themes |
| 02 | PostgreSQL migrations, rerunnable small seed and role-based tests |
| 03 | Supabase username/password authentication, operator-linked roster and immutable first workspace login timestamp |
| 04 | Authenticated workspace snapshot, private bookmarks, recipient notifications, unrated practice timers and operator-triggered verified-handle sync |
| 05 | Local secrets template, static build and Vercel API delivery path, browser and artifact tests |

## Architecture and identity

Static ES modules share the Metallic renderer. The dev server and static build produce the same allowlisted public config. In demo mode, versioned localStorage stores fixture state and simulated actions. In live mode, the app gates rendering on password authentication, membership and a successful database read. Supabase GoTrue issues the session. Auth tokens persist in localStorage so closing a tab or restarting the same browser does not discard the login. Passwords are never persisted. Refresh requests coalesce within a tab and use Web Locks across tabs when available; each operation rereads shared tokens. An expired/rejected access token is refreshed, with one retry for a 401. Transient service/network failures retain the session, while revoked refresh tokens clear it. Storage events reload other tabs on logout or account changes without reloading on ordinary token rotation. Existing tab-only sessions migrate once; the migration marker prevents a stale tab from undoing a later logout. When persistent storage is unavailable the client falls back to tab/memory storage. The browser persists appearance and notification-display preferences per member. Every database request uses the publishable key and the user's bearer token. Operator secrets belong on the maintenance machine.

Auth unit tests cover restoration, migration, shared refresh locking, transient/revoked sessions, 401 retry and a late refresh after logout. `tests/auth-browser.mjs` covers closing/reopening a tab, two-tab refresh and logout propagation using mocked Supabase HTTP responses. Notification queues remain tab-scoped in sessionStorage independently of persistent authentication.

Release verification passed with 22 Node tests, the auth browser suite and the complete live UI suite. On Vercel, a temporary browser profile signed in with a real team account, closed the browser, reopened the same profile with an expired client token timestamp, refreshed the Supabase session without another password request and propagated logout across two tabs. The temporary profile was removed after the check.

The operator creates the three Auth users and links each UUID to its existing member slot. Public signup is disabled. RPC `open_workspace()` locks the matching row and sets tracking once. The roster constraint, RLS and RPCs implement authorization. Seed has one team, three unlinked slots, 21 sample problems and 14 contests. It creates zero submissions, events, Auth accounts or ratings for real users. Metadata and durations are illustrative.

## Live page startup

After authentication and confirmation of team membership, the browser displays navigation and the selected page immediately. It loads the catalog, Recent AC and member workspace independently. The catalog compares public Supabase problem and contest IDs with the published archives. If Supabase contains additional entries, or an archive is unavailable, it reads the database catalog and retains reviewed tags from the available archives.

Recent AC appears as soon as its own request finishes. The picker becomes available once the catalog, solve history from the team snapshot and current attempt are ready. Each pending section shows its loading status and offers a retry if its request fails. Team activity polling starts once the snapshot and attempt have been restored.

On 30 November 2026, a Chromium check on the team's Vercel domain measured time until the picker was enabled and Recent AC was present. Sign-in took 5.18 seconds before the change and 2.28 seconds after it. Reopening the site with a saved session took 3.25 and 1.11 seconds respectively. These are individual observations with the same account. Both releases showed 2,540 problems.

## Schema map

| Table/view | Grain / purpose | Important constraints |
|---|---|---|
| teams | team | timezone, UUID |
| team_members | one of 3 roster slots | (team_id, member_order) unique; auth user unique; CF handle verified; rating 0; tracking start immutable after set |
| contests | canonical CF/Gym contest | `source:contest_id`, year derived from actual start time, duration, scoring kind, metadata |
| problems | one problem index in a contest | `cf:1613:C`, unique contest/index, nullable official rating, official tags, raw API provenance |
| tags | normalized detailed taxonomy | unique slug, optional parent |
| problem_tags | multi-tag assignments | source, version, confidence, review status, evidence |
| editorial_sources | one editorial reference per problem | URL, hash, fetched status; no bulk copyrighted text required |
| classification_runs | one EDA/classification run | version, method, parameters, report |
| classification_candidates | proposed tags by run/problem | confidence, evidence, review status, not automatically published |
| submissions | one CF submission per member | dedupe by member+CF submission ID, verdict, timestamp, participant type, raw payload private |
| solved_problems | one tracked accepted problem per member | dedupe member+problem, earliest eligible AC, rating snapshot |
| daily_member_stats | day/member aggregates | timezone and tracking filter; sum non-null ratings, count all tracked unique problems |
| bookmarks | member/problem | personal, RLS own |
| virtual_sessions | one member/contest attempt | one active at a time; one completed rated per contest; actual CF start and scoring version |
| rating_history | one finalized rated session | unique session, old/new/delta, algorithm version |
| team_events | one event | unique dedupe key per team, actor, source references, event time |
| notifications | event/recipient | per-member read_at, RLS own, unread index |
| sync_state | member sync cursor | last attempts, high water ID, errors; trusted backend only |
| demo_catalog_* | read-only sample catalog | no personal/secret fields, sample rows only |


## Migrations and access

Apply `0001_initial.sql` through `0004_verified_sync.sql` in filename order. The initial schema is retained. 0002 supplies the identity and session RPCs plus event/recipient triggers. 0003 reads one consistent workspace snapshot under the caller's grants and RLS. 0004 supplies the service-role-only sync transaction. Future changes use forward migrations. Seed is generated from `public/data.js` with `node scripts/generate-seed.mjs`.

Anonymous users can read catalog metadata and approved tag mappings. Private raw payloads and team data require additional privileges. Members see their own team and only their personal notifications/bookmarks. Start/end RPCs derive ownership from the JWT and duration from the catalog. The unique active-session index and row locks serialize competing starts. Retrying the same request ID returns the original session. Finish references the specific owned session. Expiry is finalized on workspace refresh or a new start. State transitions write events and fan out to the other two slots in the same transaction.

## Tracking and activity

`npm run sync:cf` reads official Codeforces user.status pages for verified roster handles. The operator runs one job at a time. Requests are sequential with a delay and bounded backoff. The job scans the complete post-login window, writes tracked submissions for all Codeforces problems, and aborts without committing a partial member snapshot if it reaches five full pages of 1,000 submissions. Re-reading the window captures changed verdicts. The expected last-success timestamp prevents stale concurrent commits. A failed job can be retried. The source participant type is retained. The worker imports no standings and applies no rating changes.

A member-problem pair contributes one earliest eligible OK after tracking started. A re-AC after the cutoff counts even if an older AC preceded it. Official rating at the eligible solve is a nullable snapshot. Unrated adds one solve and zero difficulty, and the average divides by the number of rated solves. Rejudges reconcile tracked solves, events and notification rows. The two daily lines use Asia/Ho_Chi_Minh. The team total counts a problem once for each member who solved it.

The authenticated browser reads a transactionally consistent snapshot on login, manual refresh, reconnect, return to tab and every 15 seconds while visible. Notifications come from recipient rows; unseen events stay unread and displayed pop-ups persist read status per recipient. This MVP uses polling. Hosted Realtime publication and cron remain optional future work.

## Contest and catalog behavior

Problemset supports search, rating/year/status filters, tag hiding and personal bookmarks. Problemset and random constraints have a Filter mode selector with Topic, Training and CF. The tag selector lists only entries from the selected mode. Changing mode clears the selected tag and preserves other constraints. Topic is the default. The random picker shows a 1.5-second card shuffle before revealing the problem. Reduced motion shows a static draw status for the same duration. Changing filters or leaving the page cancels the draw. Random excludes the previous choice when alternatives exist. All problem and contest links open Codeforces in a separate tab. Live sessions are persisted practice timers. Registration/submission takes place on Codeforces. The UI keeps the initial virtual rating of 0 and does not infer virtual participation from practice ACs. Official standings/replay, verified virtual performance and a versioned rating estimator require separate work.

## Deployment and acceptance

The frontend has no runtime npm dependencies. Node generates the public config, copies explicit assets into dist and skips dev dependencies on Vercel. The API deploy script uploads only that build and its header configuration. The CLI and Git workflows are described in [the README](../README.md). Verify password authentication, Supabase Data API grants and Vercel Preview with owner credentials before production. Database tests use embedded PostgreSQL with a minimal auth schema and role model. Live UI tests mock GoTrue/PostgREST HTTP responses.

## EDA plan — do not execute yet

1. First confirm web deploy and UI acceptance. Then collect a small representative sample from multiple contest years, ratings and official topics using allowed CF API/endpoints. Save raw response with timestamp, endpoint, stable ID, parser version. Prefer official API, honor access restrictions/robots/terms, avoid aggressive scraping and downloading unnecessary copyrighted editorial text.
2. Measure missing ratings, missing years, duplicate contest/index, distribution of tags/rating/year, co-occurrence, editorial availability and language. Inspect manual subset and record data quality issues. Normalize stable keys; keep nulls for unknown metadata.
3. Define taxonomy (Binary Search, DP, Graph, Trees, Math, Data Structures, Strings, Greedy etc., with subtopics). Test case-insensitive token/phrase matching, aliases, negation/context. A mentioned algorithm is not necessarily used; allow multi-label and abstention. Keep confidence/evidence/source/version in staging, do not overwrite official tags.
4. Compare rule-based classification with small LLM experiments if needed. Hand-label a held-out sample; report per-tag precision/recall/F1 and multi-label coverage/error analysis. Separate train/dev/test by contest where appropriate to avoid leakage. Measure cost/latency. Promote approved candidates into `problem_tags`; avoid auto-publishing uncertain classifications.
5. Build importer as an independent idempotent batch script with checkpoints, retry, dedupe, dry run and incremental upserts. On fresh data replace/update demo metadata deliberately; do not let mock rows accidentally overwrite API-derived verified values. Add a `catalog_mode` / real read view separate from sample view before switching UI. Validate with database tests and representative UI filters, then release.

No EDA/crawler/LLM code is included in MVP on purpose; this is a future investigation for the owner.


## Codeforces 2025 update

The owner authorized offline collection of the 2025 archive and solution-based taxonomy review. See [the data report](CODEFORCES-2025.md) for coverage, source policy, import commands and pending work. The public archive currently contains 837 problems. New collection requires a reviewed solution directly on Codeforces, while all previously collected rows are retained. Training filters expose solution_review assignments. Candidate code-operation assignments remain available for review in data files.


## Live catalog and password login

Migration 0005 exposes real-only catalog views and permits real contest practice and submission sync. Username maps deterministically to a SHA-256 derived internal Auth email. Passwords stay with the operator and Supabase Auth. The public config contains only mode, Supabase URL and publishable key. The account setup script reads uername_1/pass_1 through uername_3/pass_3 and links member_order 1, 2, 3. Internal Auth identities use members.arena.invalid. Recovery and password changes are performed through the operator script with the owner credentials.


## Random training sessions

Training attempts are persisted independently of contest timers. Each member has at most one active attempt. Selecting another problem abandons the previous attempt. Elapsed time starts when the server accepts the selection. Check AC and 30-second polling share an authenticated server endpoint. The server claims a check with a 20-second global cooldown, checks up to five pages of official submissions, and commits acceptance atomically. Failed or incomplete checks leave the attempt active. Existing accepted submissions before the attempt started do not stop its timer.

The Vercel deployment now contains api/check-ac.mjs in addition to static assets. Private Supabase settings are encrypted project environment variables. A verified CF handle is required to check submissions. While the page is open, browser polling triggers checks. On reload the last attempt is restored from Supabase.

The random problem card has a Show tags / Hide tags button with expanded state and a controlled tag region. Revealing tags reuses the existing official-tag and reviewed-training-tag display. It does not modify filters or the persisted training timer. The override is scoped to the current attempt; a new attempt or reload follows the default tag-hiding constraint again. The card omits the YOUR NEXT CHALLENGE label, Bookmark and Pick again controls; selection uses the primary Pick random problem button above the card. Browser checks verify reveal/hide, unchanged attempt ID/start time and default hiding after reload/new selection.

Migration 0012 adds authenticated `cancel_training(attempt_key)`. The Cancel problem button abandons the caller's specified active attempt and records its finish time, then returns the random page to the ready state. The same problem remains eligible if unsolved, and a later selection creates a new timer. Repeated cancellation is idempotent; stale requests cannot cancel a newer attempt, another member's attempt or undo an accepted attempt. Member/attempt locks serialize cancellation with start and acceptance updates. Background Codeforces activity tracking remains enabled independently of random timers.

The browser ignores stale training-status responses across mutations, disables repeated cancellation while saving, and retains the active timer if cancellation fails. Database tests cover ownership, anonymous/unlinked access, retry, starting the same problem again and acceptance races. Browser checks cover errors, cancellation during an in-flight AC check, reload and selecting another problem. Apply with `node --env-file=.env scripts/release-training.mjs --apply --cancel` before deploying the button.


## Compact random card and recent teammate ACs

The random result uses a compact two-column layout on desktop and stacks on mobile. Recent AC displays the ten latest accepted submissions from all team members, ordered by acceptance time. Rows show member, problem link, rating, relative time and exact timestamp in UTC+7. Every OK submission is a separate row, including repeated ACs of one problem. View all opens the complete imported history with 50 rows per page, using a stable timestamp/member/submission cursor. Workspace polling updates the list, and relative timestamps refresh alongside the attempt timer.


## Accepted submission history

Migration 0007 stores imported lifetime AC metadata independently of tracked solve metrics. accepted_history combines that history with current OK submissions, deduplicates by member and submission ID, and includes the viewer. A security-definer RPC scopes each request to the caller team. No anonymous access is granted. import-accepted-history.mjs reads complete user.status pages for verified handles and replaces one member history transactionally only after all pages succeed. Run it again to refresh historical or out-of-catalog results. Live timer ACs enter the feed through current submissions and workspace polling.


## Solve duration and notification read status

Migration 0008 adds duration_seconds to accepted_history by matching member, problem and submission against an accepted timed attempt. Historical submissions without a matching timer return null and display a dash with an explanation. Solve time is displayed in HH:MM:SS in Recent AC and All AC. Opening notifications marks loaded unread event IDs as read for the current member. Incoming notifications are also marked while the panel remains open. Updates are batched and persisted through RLS-protected read_at updates. Read controls and the redundant unread tab were removed. A failed write retains unread status and offers retry by reopening.


## Post-tracking activity from all Codeforces problems

Migrations 0009 and 0010 scope history to each member's immutable tracking_started_at. The browser calls the authenticated activity endpoint at login and every 30 seconds, including when there is no active random attempt. Background checks rotate through verified team members. A team lease serializes scans and enforces a 20-second cooldown. Each complete official user.status scan imports post-cutoff submissions regardless of catalog membership. Incomplete scans preserve prior state and retry later.

The trusted commit resolves known contest aliases, reconciles accepted history and rejudges, derives first solves, generates deduplicated team events with metadata for out-of-catalog problems, and completes matching random timers in one transaction. Snapshot and daily stats derive from all tracked first solves. Earlier history remains excluded from these queries. Recent AC lists submission rows, so repeat accepts remain separate. Notification events remain first-solve events per member/problem. Missing random timers have no measured solve duration.

Manual operator sync uses the same claim, scan and commit functions. The currently supported complete scan window is up to 5,000 submissions with bounded request time, matching the original sync batch capacity. If a complete window cannot be fetched, no partial result is committed. Background processing requires an open signed-in page. Returning to the web scans the post-tracking window again.

## Recent AC card presentation

Recent AC and All AC share individual flat cards. The problem title is the primary link, with difficulty and measured solve duration displayed as large separate metrics. Cards use compact padding and spacing, with the problem code and member identity sharing one line below the title; submission ID and acceptance timestamps sit in a quieter footer. Backgrounds, borders, text and member name colors follow the active light/dark theme. Bold badges retain white H, N and D on green, gold and pink backgrounds respectively. The compact layout is preserved. Metrics stack below the title on mobile. Missing measured durations retain the existing dash and explanatory tooltip. Browser checks cover both themes, metric elements, text sizes, pagination and mobile overflow.

## AC notifications for the whole team

Migration 0011 includes the solver among AC notification recipients. Random and direct Codeforces solves, including problems outside the catalog, use the same event trigger. Existing tracked AC events receive missing recipients without resetting read status. Notifications remain deduplicated per first solved problem and recipient; repeated syncs do not send them again. Other event recipient rules and RLS remain unchanged. Release with `node --env-file=.env scripts/release-training.mjs --apply --notify-all`. Database tests verify all three recipients for random and external solves, own notifications in the snapshot, team isolation and idempotent sync. Browser tests verify the solver's toast, inbox and automatic read status.

## Displayed pop-ups are read automatically

Event pop-ups mark their displayed event IDs as read after rendering in a visible browser tab. Updates use the same recipient-scoped, batched RLS writes as the inbox, and workspace polling retries failed writes. Every unread event is queued, oldest first, without a three-event cap or summary substitution. One event pop-up is active at a time and keeps its full seven seconds of visible time, including after its read flag is saved. Hidden tabs do not advance the queue, consume display time or mark unseen events read. Returning to the tab resumes the active pop-up, starts pending items and refreshes unread events even if their IDs were already loaded while hidden. Hover/focus still pauses a pop-up; manual dismissal advances to the next.

Active/pending event IDs, remaining display time and displayed IDs are stored per member in sessionStorage. Reloading the same browser session resumes an unfinished pop-up even if it is already marked read. Generic workspace messages cannot evict event pop-ups. Opening the inbox still marks loaded notifications as read without removing an already queued pop-up. Disabling pop-ups leaves new events unread until the inbox is opened or pop-ups are enabled again. No database migration is required. Browser checks simulate an hour in a hidden tab, an AC arriving with no active pop-up, batches exceeding three events, reload during display, disabled pop-ups and both Recent AC themes.

## Owner-requested progress reset

`node --env-file=.env scripts/reset-progress.mjs` previews member progress counts without writing. Use `--apply` only for an explicit owner request to reset all three members. The transaction locks progress writes, archives the exact prior rows in private `arena_ops.progress_resets`, deletes submission/solve history, random attempts, AC events and their notifications, clears sync checkpoints and invalidates activity leases. It advances the tracking cutoff to the reset timestamp so earlier Codeforces submissions cannot return on the next sync. Accounts, verified handles, bookmarks, catalog and virtual contests remain unchanged.

The immutable tracking trigger is disabled only inside the locked administrative transaction and re-enabled before commit. Normal application access cannot reset tracking. A second copy of the archive is saved under ignored `.local-backups/progress-reset-<id>.json`; if the local write fails after commit, the private database copy remains available. The operation is not a deploy migration and does not run during setup or ordinary sync. Database tests cover preserved data and other teams, private backups, restored trigger protection, invalidated in-flight syncs, exclusion of old submissions and acceptance of new ones after reset.

Owner-requested reset completed on 29 November 2026 at 02:50:39 UTC+7 (archive ID `eb7def4f-7694-4435-a343-0919c145991d`). Archived 1,343 history rows, 7 submission rows, 7 solved rows, 43 random attempts, 11 AC events and 33 corresponding notifications. Post-reset checks confirmed zero solve/history/attempt/AC-event rows, three working account logins, an empty Recent AC feed, zero dashboard solves, successful background sync and 837 retained real problems. Both the private database archive and local archive are present; tracking protection is enabled. No frontend deployment was needed.
