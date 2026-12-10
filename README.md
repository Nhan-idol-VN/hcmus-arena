# HCMUS-DoiTuongThuy rửa hận

A Codeforces training arena for a three-person ICPC team (Nhân, Hiếu, Đức). Members draw problems that target the techniques they are weak at, solve against a timer, have accepted submissions verified from Codeforces and follow each other's progress. Built with static JavaScript, Supabase and Vercel.

**[▶ Try the demo, no account needed](https://hcmus-arena-staging.vercel.app/?demo)** · [Team sign-in](https://hcmus-arena-staging.vercel.app)

![Random problem draw showing official tags and technique labels](hcmus-arena/docs/screenshots/random.png)

## The problem

Codeforces tags are broad. Knowing that a problem is `dp` or `math` is not enough to pick practice for a specific technique, and each teammate's progress is scattered across separate accounts. This project addresses both with a problem catalog labelled by technique from its solutions, and a shared training workspace.

## Features

- **Random Problem:** filter by rating, year, solve status and tag, then draw. The timer is stored on the server, so it survives a page reload.
- **Check AC:** the server verifies submissions against Codeforces. Problems solved directly on Codeforces, including ones outside the catalog, are recorded while a member has the site open.
- **Problemset:** search and filter in three modes: knowledge area (**Topic**), specific technique (**Training**) and official Codeforces tag (**CF**).
- **Team activity:** recent accepted submissions, notifications when a teammate solves a problem, personal bookmarks and daily statistics.
- **Public demo:** visitors can browse all seven pages. Demo data is labelled, stays in the visitor's browser and never reads or writes team data.

![Problemset with filters and two layers of tags](hcmus-arena/docs/screenshots/problemset.png)

## In numbers

| | |
|---|---|
| Problems in the catalog | **6,122** problems from 1,022 contests (2013–2014 and 2017–2025) |
| Problems with technique labels | **5,847** (about 95%), 9,800 label assignments |
| Topic dictionary | 402 tags in 14 groups, each with a definition and notes on telling it apart from similar tags |
| Database | 12 PostgreSQL migrations |
| Tests | 23 Node tests plus Playwright browser suites |

## Data collection and classification

```mermaid
flowchart LR
  API["Codeforces API<br/>contests, problems, ratings, tags"] --> M["Yearly metadata"]
  E["Solutions / editorials"] --> R["Read the solution,<br/>pick dictionary tags"]
  D["dictionary.json"] --> R
  M --> R
  R --> V["Validate tags,<br/>reasons and sources"]
  R -- "not enough evidence" --> P["Left unlabelled,<br/>recorded for later review"]
  V --> J["Static JSON for the web<br/>and Postgres"]
```

**1. Metadata.** Contests, problems, ratings and official tags come from the Codeforces API. The collector spaces out and retries requests, merges problems shared between two divisions (same name, same start time) and never drops stored data just because one fetch failed. → [collect_cf2025.py](hcmus-arena/scripts/collect_cf2025.py)

**2. Dictionary.** Labels can only be chosen from [dictionary.json](dictionary.json). A new tag needs a definition, a group and supporting grounds before it is merged.

**3. Solution-based classification.** A label reflects how the solution actually uses a technique. It is not inferred from the problem name, official tags or a single keyword. The work is split by year into packages for AI agents, which share one [rule set](hcmus-arena/handoff/codeforces-year-kit/PROMPT.md) and one [output format](hcmus-arena/handoff/codeforces-year-kit/OUTPUT.md) (both in Vietnamese). Every label has a role (`primary`, `supporting` or `alternative`), a short reason and a source link.

**4. Validation and import.** Scripts and tests check tags against the dictionary, check sources and reasons, check shared-problem mappings and import into PostgreSQL twice in a row. Full solution texts are not stored.

Example: [2065G, Skibidus and Capping](https://codeforces.com/contest/2065/problem/G)

| | |
|---|---|
| Codeforces tags | `combinatorics`, `math`, `number theory` |
| Project labels | **Prime Factorization** (primary), **Least Common Multiple** (supporting) |
| Reason (translated) | Group the two numbers by how many prime factors they have, to count the pairs whose least common multiple is a product of two primes. |
| Source | [Editorial](https://codeforces.com/blog/entry/139178) |

A source link does not always point to the editorial itself. More than half of the assignments link to the contest page because the collected data carried no blog link. Per-year details: [data coverage](hcmus-arena/docs/CODEFORCES-2017-2019.md) (Vietnamese).

## Engineering highlights

**Authorization lives in the database.** Row Level Security limits each member to their own team's data, and notifications and bookmarks are readable only by their owner. Important writes go through `SECURITY DEFINER` functions that take identity from the JWT rather than from any ID sent by the browser. Anonymous visitors can read only the problem catalog. → [migrations](hcmus-arena/supabase/migrations/)

**Accepted submissions are not trusted from the client.** A serverless function calls the Codeforces API itself, using a verified handle. The team shares one lease with a 20-second cooldown to avoid hammering the API. A failed or incomplete scan leaves the previous state untouched, and rescanning creates no duplicate solves or notifications. → [check-ac.mjs](hcmus-arena/api/check-ac.mjs)

**No framework and no runtime libraries in the frontend.** The UI is written as plain ES modules. Session handling is implemented in the project: token refresh, cross-tab locking with Web Locks, synchronized sign-out and keeping the session through temporary network failures. → [auth.js](hcmus-arena/public/auth.js)

**Database tests run on real PostgreSQL, not mocks.** PGlite applies the migrations inside the test run to check access rules, races between starting, cancelling and accepting an attempt, and repeated catalog imports. → [tests](hcmus-arena/tests/)

**Pages load in independent parts.** Navigation appears right after sign-in, while the catalog, recent submissions and team data load separately. In one measurement on a 2,540-problem build, sign-in dropped from 5.18 to 2.28 seconds and reopening from 3.25 to 1.11 seconds. → [notes](hcmus-arena/docs/IMPLEMENTATION.md#live-page-startup)

## Architecture

```mermaid
flowchart LR
  B["Browser<br/>ES modules, catalog JSON"]
  subgraph Vercel
    S["Static files"]
    F["/api/check-ac"]
  end
  subgraph Supabase
    A["Auth"]
    D[("Postgres<br/>RLS + RPC")]
  end
  CF["Codeforces API"]
  S --> B
  B -- sign in --> A
  B -- "JWT + publishable key" --> D
  B -- request AC check --> F
  F -- "secret key, server only" --> D
  F --> CF
```

## Current limitations

- The site serves exactly one three-person team. An operator creates the accounts; there is no self-service registration.
- Virtual Contest is a practice timer only. It does not compute a virtual rating from official standings.
- Codeforces sync runs while someone has the site open; there is no background cron job.
- 275 problems from 2025 are still waiting for their solutions to be read and labelled.
- Label accuracy has not been measured against an independent hand-labelled set.

## Run locally

Requires Node.js 22.9 or later.

```sh
cd hcmus-arena
npm ci
npm run dev        # http://127.0.0.1:3000
npm test
```

A fresh clone runs in demo mode with no configuration. To run against Supabase, copy `.env.example` to `.env` and set `ARENA_MODE=live`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (add `SUPABASE_SECRET_KEY` for server-side tasks). `npm run build` writes `dist/`. [Setup and operations guide](hcmus-arena/README.md) (Vietnamese)

## Repository layout

| Path | Contents |
|---|---|
| `hcmus-arena/public/` | UI and the problem catalog used in the browser |
| `hcmus-arena/api/` | AC verification API |
| `hcmus-arena/supabase/` | Schema, migrations, RLS policies, seed |
| `hcmus-arena/data/`, `dictionary.json` | Yearly datasets and the topic and technique dictionary |
| `hcmus-arena/scripts/`, `hcmus-arena/tests/` | Build, sync, data import and tests |

More documentation: [architecture and behaviour](hcmus-arena/docs/IMPLEMENTATION.md) · [data coverage by year](hcmus-arena/docs/CODEFORCES-2017-2019.md) (Vietnamese) · [2025 data report](hcmus-arena/docs/CODEFORCES-2025.md) (Vietnamese)
