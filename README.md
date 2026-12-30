# News Digest

A mobile-first, reels-style news digest: one story per screen, summarized into a short TLDR and key points by an LLM chain, personalized to the topics a user chooses (onboarding: 1–5 of 15; Settings: any number), and saved to Appwrite.

The product and engineering plan is in [PLAN.md](./PLAN.md); the visual contract is in [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md); the working handoff is in [HANDOFF.md](./HANDOFF.md). **M0–M6, M8, and M9 are complete (M5 manual iOS/Android check still recommended); Appwrite Site deployed at https://newsdigest-6b336856.appwrite.network; remaining M7 hardening items are next.**

**Current status (2026-12-30):** `ingest-feeds` (M9 deployment `6b3487252bd8c7a589eb`) and `process-stories` are deployed in Appwrite and enabled hourly. The Next.js site is live on Appwrite Sites at **https://newsdigest-6b336856.appwrite.network** (site `newsdigest`, active deployment `6b348c6601c8bb01890b`). See [HANDOFF.md](./HANDOFF.md) for the latest data snapshot and full state.

## What is in place (M0–M6, M8, M9)

- Next.js 16 (App Router, TypeScript), Tailwind CSS v4, and shadcn/ui (Base UI, dark-first theme).
- Editorial design system (warm ink and newsprint paper, a scarce ember accent, Fraunces display type, Geist UI type) applied across auth and the app shell.
- A responsive app shell at `/` with an account menu.
- Appwrite Auth via the official `@appwrite.io/react` Next.js SSR integration:
  - `/login`, `/signup`, `/forgot-password`, `/reset-password` — shadcn forms with React Hook Form + Zod.
  - `src/app/api/appwrite/[...appwrite]/route.ts` — SSR auth handler (sign-up, sign-in, sign-out).
  - `src/components/providers.tsx` and `src/lib/appwrite/auth-server.ts` — session provider and server-side `getCurrentUser` / `requireUser`.
  - `src/proxy.ts` — redirects signed-out visitors from `/onboarding`, `/settings`, and `/saved` to login.
  - `src/components/layout/account-menu.tsx` — signed-in menu with Settings and Sign out.
- Topic onboarding at `/onboarding`:
  - The 15-topic, 61-subtopic taxonomy is seeded idempotently with `npm run seed:taxonomy`.
  - Onboarding lets readers choose 1–5 topics (sixth disabled) and optionally narrow any topic to specific subtopics. Settings uses the same picker without the 5-topic cap, so readers can follow more topics later; the server allows more than five once onboarding is complete and enforces the 1–5 cap during onboarding.
  - A Server Action validates the selection against the active taxonomy and saves it to the reader's owner-scoped `preferences` row using the Appwrite session client.
  - Signed-in readers who have not completed onboarding are redirected to `/onboarding` from `/`, `/settings`, and `/saved`.
- Settings at `/settings`: the same picker preloaded with saved choices (no 5-topic cap after onboarding), a Local News region picker (device location via browser geolocation + reverse geocode, or city search/autocomplete via Open-Meteo restricted to India; All India default), plus account details and sign out. Unknown cities get a region-tagged Google News source created on demand by `ingest-feeds` from stored preferences; For You filters Local News stories by the reader's region.
- Saves and sharing (M6):
  - Feed card action rail with optimistic bookmark toggle (ember active state, toast, idempotent ready-story-validated Server Action, owner-scoped bookmark rows) and share button (Web Share API with clipboard fallback + toast). Signed-out bookmark taps open a sign-in prompt, remember the pending bookmark, and auto-save it after sign-in/onboarding.
  - `/saved` — protected saved-stories list (newest saved first, orphan-safe join), remove with optimistic UI, and empty state.
  - `/story/[id]` — public shareable story page with paper digest card, image, TLDR, key points, source/date, AI-summary disclosure, "Read original"/"Open in feed" links, canonical + Open Graph/Twitter metadata, and 404 for unknown or non-ready IDs.
- Scale & caching (M8):
  - Taxonomy TTL cache (5 min, in-flight dedupe) across requests; Top Stories page/API cached per instance for 60s with CDN-friendly `public, s-maxage=60, stale-while-revalidate=300`; personalized For You remains `private, no-store`.
  - Feed cursors are opaque encoded tokens; For You splits non-local subtopics from regional Local News, queries each stream through indexed lookups (`status_subtopic_region_published` added), and merges deterministically — replacing the previous up-to-10×100-row scan. Local-news stories default `region: india`, including worker fallback for local classifications.
  - Rate limiting: `/api/feed` 120 req/min/IP and `/api/appwrite` 30 req/min/IP, returning `429` + `Retry-After`; signed-in view-switch prefetch now happens only on hover/focus intent (no blind mount double fetch).
- User-defined interests (M9):
  - Onboarding and Settings share a custom-interest editor (free-form input, suggestions from active shared interests, removable chips, no per-user cap); custom interests are stored separately in `preferences.customInterestSlugs` and **do not count toward onboarding's 1–5 curated-topic limit**.
  - Shared canonical `interests` table (validated slugs/labels, blocklist/URL rejection, per-user creation rate limit, global active cap 50); public read, authenticated create via Server Action.
  - `ingest-feeds` creates/reactivates one shared Google News source per followed active interest (`<label> when:2d`, `itemLimit=8`), tags stories with `interestSlug`, and deactivates unfollowed/disabled sources.
  - For You merges curated, regional Local News, and custom-interest streams with global story-ID dedupe and `{a,b,c}` cursors; story cards show the custom-interest label as the chip; Top Stories hides disabled-interest stories.
- Preference selection rules (onboarding 1–5 cap, Settings full-catalog cap, topic/subtopic canonicalization, inactive ID rejection, custom-interest validation) have unit coverage via `npm test` (87 passing).
- Interest validation/tests live in `src/lib/interests/`; ingestion custom-source tests are in `tests/unit/ingest-feeds.test.ts`.
- Feed ingestion:
  - `npm run seed:sources` seeds 47 free sources: 15 Google News topic/query feeds, 2 Hacker News Algolia queries, and 30 RSS feeds spanning general news, India/local, business, personal finance, health, science, climate, sports, entertainment, education, lifestyle, and technology. Each is mapped to a valid default subtopic.
  - `functions/ingest-feeds` implements RSS/Atom, Google News, and Hacker News Algolia adapters with normalization, URL canonicalization + SHA-256 dedupe, image/excerpt extraction, per-source failure isolation, and rate-limit cooldown. YouTube can be sourced two ways: channel Atom feeds as `kind: "rss"` sources, or automatically by curated topic using the reader's existing selections. `ingest-feeds` creates `youtube-<topicId>` Google News sources (`site:youtube.com <topic> when:2d`) for followed topics and deactivates unfollowed ones; `process-stories` extracts title + description (watch page `shortDescription`/meta description with feed fallback), no transcript support yet.
  - Sources can override the 48-hour freshness window with `maxAgeHours` (for example the React HN query and the HackerRank blog, which publish less often).
  - The `ingest-feeds` Appwrite Function runs hourly with only `rows.read` and `rows.write` scopes and inserts pending story candidates without calling an LLM.
  - `npm run ingest:feeds` runs the same ingestion core locally with the setup key for debugging.
  - `npm run seed:stories` seeds 20 ready fixture stories across all 15 topics for feed UI work.
  - Fixture feed, HN JSON, and normalization coverage lives in `tests/unit/ingest-feeds.test.ts`.
- LLM chain:
  - `functions/process-stories` claims pending candidates, extracts readable article text, classifies each story against the active taxonomy with **Jev 1.16** (`typesafe/jev-1.16` via OpenRouter's Decisions API), summarizes it with **Gemini 2.5 Flash Lite** (`google/gemini-2.5-flash-lite`), validates the result, and publishes only complete `ready` stories.
  - Extraction respects `robots.txt`, uses Readability/`jsdom`, falls back to the feed excerpt when it is at least 300 characters, and records a SHA-256 content hash. Full article text is never stored.
  - Summary prompts are versioned (`m4-v2`). Summary output is parsed as JSON, validated with Zod against strict length limits (TLDR ≤ 240 chars; 2–3 key points ≤ 120 chars each), and given one repair attempt; invalid summary after repair ends the story as `failed`. The Jev decision is validated against the taxonomy; low-confidence, refused, or invalid choices fall back to the source's default subtopic.
  - Queue handling includes per-story claims, a 10-minute stale-lock reclaim, attempts with 1/5/15/60-minute backoff, a max-attempt cap, a 150-second run budget (staying under the 300-second Function timeout), and structured per-story/run logs. OpenRouter config/account errors stop the run and release the current story without consuming an attempt.
  - The summary model is `google/gemini-2.5-flash-lite`; the classification model is `typesafe/jev-1.16`. The M4 evaluation, Jev validation, and costs are recorded below.
  - `npm run reprocess:stories -- --ids=<id>,<id> [--dry-run]` resets selected stories (including ready/failed) back to `pending`, clearing generated fields. `--source-id=<id>` resets up to `--limit` ready stories from one source.
  - Process-stories unit coverage lives in `tests/unit/process-stories.test.ts` (schema validation, prompt delimiters, summary repair, Jev decisions/fallback, OpenRouter error mapping, extraction including YouTube title+description, queue claiming, retries, config errors, stale locks, and the run budget).
- Lazy environment validation with clear missing/invalid messages:
  - `src/lib/env-schema.ts` — Zod schemas
  - `src/lib/env.ts` — server-only, lazily validated env
- Appwrite SDK wiring:
  - `src/lib/appwrite/server.ts` — server-only read client for public content
  - `src/lib/appwrite/auth-server.ts` — server-side session helpers
  - `src/lib/appwrite/config.ts` — client-safe public config (inlined `NEXT_PUBLIC_*`)
  - `src/lib/appwrite/ids.ts` — database/table ID resolution with defaults
- A declarative Appwrite TablesDB schema (`scripts/appwrite-schema.ts`) and an idempotent provisioning script (`scripts/setup-appwrite.ts`).
- Reels feed (M5):
  - `src/lib/stories/` — shared ready-story query for Top Stories and For You (expands selected topics to active subtopics, unions narrowed subtopic follows, newest first), DTO mapping with taxonomy names, and Zod-validated feed query params.
  - SSR initial page at `/` plus `/api/feed?cursor=&limit=&view=` cursor paging (`limit` 1–20, default 10); For You responses are `private, no-store`, Top Stories are publicly cacheable for 60 seconds.
  - Client feed at `src/components/feed/` — scroll-snap full-screen cards with background image (gradient fallback), topic/source/relative-time, Fraunces headline, TLDR, key-point list, external link, AI-summary disclosure, story-rail position indicator; infinite scroll via `IntersectionObserver` with dedupe by story ID, loading/error/end/empty states.
  - Signed-in header with For you / Top switch backed by the URL (`/?view=top`), Settings and Saved shortcuts, account menu; signed-out visitors get Top Stories plus sign-in/sign-up actions. Desktop centered 480px column with ↑/↓ and j/k keyboard navigation, reduced-motion support, 360×640 card fit.

Remaining M7 hardening after Appwrite Sites deployment: responsive/accessibility QA, error/robots metadata review, custom domain, SMTP/password-reset email, and runbook.

Auth and preferences notes: password-reset and other Appwrite emails require an email/SMTP provider configured in the Appwrite project. The server API key needs database read scopes plus `users.read`, `users.write`, and `sessions.write` for SSR auth; preference writes use the reader's session and the `preferences` owner row permissions, not a server write key. Session-reading routes export `instant = false` because Next.js Cache Components is enabled and auth is request-time.

## Stack

- Next.js 16.5, React 19, TypeScript
- Tailwind CSS 4, shadcn/ui (`base-nova` preset, Base UI)
- Appwrite: Auth (`@appwrite.io/react` SSR handlers + `@tanstack/react-query`), Databases (TablesDB API via `node-appwrite` 33.x), and Functions
- OpenRouter — Jev 1.16 classification and Gemini 2.5 Flash Lite summaries, called only from the deployed `process-stories` Function

## Prerequisites

- Node.js 20.18+ (tested on Node 22)
- npm (the repo commits `package-lock.json`; pnpm/corepack was not usable in the initial environment)
- An Appwrite project with the TablesDB API available
- An OpenRouter API key, stored only in the `process-stories` Function environment

## Quick start

```bash
npm install
cp .env.example .env.local   # then fill in the Appwrite values
npm run check:env             # validates the Next.js runtime environment
npm run appwrite:setup -- --dry-run   # prints/validates the schema, no API calls
npm run appwrite:setup        # creates missing tables/columns/indexes (safe to rerun)
npm run seed:taxonomy -- --dry-run   # validates the 15 topics / 61 subtopics, no API calls
npm run seed:taxonomy         # upserts the active taxonomy (safe to rerun)
npm run seed:sources -- --dry-run    # validates the Google News / Hacker News / RSS source mix
npm run seed:sources          # upserts the feed sources (safe to rerun)
npm run seed:stories -- --dry-run    # validates the ready fixture stories
npm run seed:stories          # upserts development fixture stories for the feed UI
npm run ingest:feeds          # optional manual ingestion run using the local setup key
npm run dev                   # http://localhost:3000
```

All routes read the Appwrite project config (and the root layout reads the session cookie), so `.env.local` must contain the endpoint and project ID before the app starts. Missing or invalid env values fail with a clear message rather than starting with partial configuration.

### Appwrite keys

| Variable                 | Used by                                | Notes                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------ | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `APPWRITE_SETUP_API_KEY` | Setup, seed, and local ingest scripts  | Local-only key with permission to manage the database, tables, columns, and indexes, plus rows read/write for taxonomy/source/story seeding and `npm run ingest:feeds`. Never deploy it or expose it to the browser.                                                                                                                                                   |
| `APPWRITE_API_KEY`       | Next.js server (local/non-Sites hosts) | Server-only fallback key for reads and SSR auth handlers. Scopes: `databases.read`, `tables.read`, `columns.read`, `indexes.read`, `rows.read`, `users.read`, `users.write`, `sessions.write`. On Appwrite Sites the app uses the per-request ephemeral `x-appwrite-key` header instead, so this key does not need to be stored there. Never expose it to the browser. |

The deployed `ingest-feeds` and `process-stories` Functions use their own runtime keys with only `rows.read` and `rows.write`. The OpenRouter key exists only as `LLM_API_KEY` in the `process-stories` Function environment. No Function key or LLM key belongs in `.env.local`.

The provisioning script targets the TablesDB API (`TablesDB`, tables/rows/columns/indexes). It creates missing resources and reconciles table metadata; it never deletes data. If an existing column or index conflicts with the schema, it stops with an error instead of altering or dropping it.

## Scripts

| Script                                | Purpose                                                                                  |
| ------------------------------------- | ---------------------------------------------------------------------------------------- |
| `npm run dev`                         | Start the Next.js dev server                                                             |
| `npm run build`                       | Production build                                                                         |
| `npm run start`                       | Serve the production build                                                               |
| `npm run lint`                        | ESLint                                                                                   |
| `npm run typecheck`                   | Generate Next.js types and run `tsc --noEmit`                                            |
| `npm run format` / `format:check`     | Prettier write / check                                                                   |
| `npm run check:env`                   | Load `.env.local` the way Next.js does and validate runtime env                          |
| `npm run appwrite:setup -- --dry-run` | Validate and print the Appwrite schema without API calls                                 |
| `npm run appwrite:setup`              | Idempotently provision the Appwrite schema                                               |
| `npm run seed:taxonomy -- --dry-run`  | Validate the topic/subtopic seed without API calls                                       |
| `npm run seed:taxonomy`               | Idempotently upsert the 15 topics and 61 subtopics                                       |
| `npm run seed:sources -- --dry-run`   | Validate the source seed without API calls                                               |
| `npm run seed:sources`                | Idempotently upsert the Google News, HN Algolia, and RSS sources                         |
| `npm run seed:stories -- --dry-run`   | Validate the fixture story seed without API calls                                        |
| `npm run seed:stories`                | Upsert the development-only ready fixture stories                                        |
| `npm run ingest:feeds`                | Run the ingestion core locally (optional `--source-id=<id>`)                             |
| `npm run reprocess:stories`           | Reset stories to `pending` after prompt/model changes (admin)                            |
| `npm run resolve:google`              | Resolve existing Google News story URLs to publishers and requeue (optional `--dry-run`) |
| `npm test`                            | Run preference, ingestion, and process-stories unit tests                                |

## Appwrite schema

Source of truth: [scripts/appwrite-schema.ts](./scripts/appwrite-schema.ts). The plan's collection names map to TablesDB tables:

| Table (default ID) | Access                              | Purpose                                                                                           |
| ------------------ | ----------------------------------- | ------------------------------------------------------------------------------------------------- |
| `topics`           | public read, no client writes       | The curated 15 topics                                                                             |
| `subtopics`        | public read, no client writes       | Subtopics under each topic                                                                        |
| `sources`          | private (server/function keys only) | Google News, Hacker News Algolia, and free RSS/Atom feeds                                         |
| `stories`          | public read, no client writes       | Ingested candidates and published digests (status, TLDR, key points, topic/subtopic, token usage) |
| `preferences`      | row security + user create          | Per-user topic/subtopic selections; row ID = user ID                                              |
| `bookmarks`        | row security + user create          | Per-user saved stories                                                                            |

`preferences` and `bookmarks` grant table-level `create(users)` so an authenticated session can create its row; **row-level permissions must then be set to the owner** (read/update/delete for that user only). Rows for public tables are written only by server-side code or Functions.

## `ingest-feeds` Function

- Runtime `node-22`, entrypoint `dist/main.js`, build command `npm install && npm run build`.
- Scheduled hourly (`interval: 60`); Appwrite's current plan does not allow shorter intervals. Manual execution is available from the console or API with `?sourceId=<source-id>` to test one source.
- Scopes: `rows.read`, `rows.write`.
- Environment: `APPWRITE_DATABASE_ID`, `APPWRITE_SOURCES_COLLECTION_ID`, `APPWRITE_STORIES_COLLECTION_ID`, `FEED_ITEM_LIMIT` (default 8), `MAX_AGE_HOURS` (default 48). Optional: `FETCH_TIMEOUT_MS`, `GOOGLE_RESOLVE_TIMEOUT_MS`, `GOOGLE_RESOLVE_CONCURRENCY`, `RATE_LIMIT_COOLDOWN_MINUTES` (default 30), `FEED_USER_AGENT`.
- Each source is fetched and isolated independently. The Function logs structured per-source counts (`fetched`, `considered`, `inserted`, `skipped`, `errors`, `capped`, `durationMs`) plus a run total, and updates `lastFetchedAt` / `lastError` on the source row. An HTTP 429 sets a cooldown before the source is retried. `maxAgeHours` on a source row overrides `MAX_AGE_HOURS` for that source.
- Google News candidates resolve to the publisher URL: direct redirects are followed, and when Google serves its HTML interstitial instead the article's `data-n-a-*` signals are exchanged through Google's batchexecute endpoint for the original article URL. Unresolved candidates are skipped (counted in `unresolvedGoogleLinks`) rather than inserted, so the worker queue is not filled with unprocessable Google links.
- Hacker News Algolia sources parse the JSON `hits` list; only link posts with their own URL are queued (Ask HN/self posts are skipped), and the source name is derived from the linked publisher.
- Reddit was removed after its unauthenticated RSS endpoints returned 404/429 from both local and Appwrite Cloud networks. The Reddit source rows and candidates were deleted, and the `reddit` kind was dropped from the schema.
- Current source notes: Guardian World and Guardian Business intermittently return 403 from Appwrite Cloud; Google News searches can return bursts of 429 and enter cooldown. Such failures are isolated. Indian Express feeds were replaced by The Hindu and Mint section feeds after consistent 403s.
- Candidate rows are inserted as `status: "pending"`, `attempts: 0`, `nextAttemptAt: now`, with `sourceId`, `sourceName`, title, optional excerpt/image, publishedAt, ingestedAt, and the canonical URL hash. No LLM is called.

## `process-stories` Function

- Runtime `node-22`, entrypoint `dist/main.js`, build command `npm install && npm run build`, timeout 300 seconds, scopes `rows.read` and `rows.write`. Scheduled hourly (`interval: 60`); Appwrite's current plan does not allow shorter intervals.
- Environment: `APPWRITE_DATABASE_ID`, `APPWRITE_STORIES_COLLECTION_ID`, `APPWRITE_SOURCES_COLLECTION_ID`, `APPWRITE_TOPICS_COLLECTION_ID`, `APPWRITE_SUBTOPICS_COLLECTION_ID`, `APPWRITE_ENDPOINT` (regional endpoint), `LLM_PROVIDER=openrouter`, `LLM_MODEL=google/gemini-2.5-flash-lite` (summaries), `LLM_CLASSIFY_MODEL=typesafe/jev-1.16` (classification), `LLM_API_KEY` (secret), `PROCESS_BATCH_SIZE=80`, `PROCESS_CONCURRENCY=3`, `PROCESS_RUN_BUDGET_MS=150000`. Tunable defaults: `MAX_ATTEMPTS` (5), `STALE_LOCK_MINUTES` (10), `CLASSIFY_CONFIDENCE_THRESHOLD` (0.6), `LLM_BASE_URL`, `LLM_TIMEOUT_MS` (60000), `LLM_MAX_OUTPUT_TOKENS` (1200), `FETCH_TIMEOUT_MS` (15000), `CLASSIFY_MAX_CHARS` (2000), `SUMMARIZE_MAX_CHARS` (20000), `ARTICLE_USER_AGENT`.
- Manual execution accepts `?model=<summary-slug>`, `?classifyModel=<jev-slug>`, and `?storyIds=<id1>,<id2>` for evaluation. Normal runs use `LLM_MODEL`, `LLM_CLASSIFY_MODEL`, and the pending queue.
- The worker selects pending stories with `nextAttemptAt <= now`, oldest first, and caps each run at the batch size and the run budget. Stories still processing after `STALE_LOCK_MINUTES` are reclaimed; exhausted stale locks become `failed`. Transient failures go back to `pending` with backoff; permanent failures become `failed`; OpenRouter auth/credit/model errors stop the run and release the current story without burning an attempt.
- Published stories store `summary`, `keyPoints`, `topicId`, `subtopicId`, `summarySource`, `classificationSource`, `classificationConfidence`, `llmModel`, `promptVersion`, `contentHash`, `processedAt`, cumulative token counts, and an extracted `og:image` when one was found. `llmModel` is the summary model; `classificationConfidence` stores Jev's confidence for the classification (including source-default fallbacks); per-story logs also carry `classificationModel` and Jev classification token counts. No article body is stored.

### Model evaluation (M4)

Three pending stories were processed through the deployed Function on 2026-12-29 using a single chat model for both stages: a Guardian Environment feature on ecocide law, a Verge guide to Congress's Big Tech agenda, and a Hindu Business story on a room-temperature quantum computer. This comparison ran against prompt `m4-v1`. The deployed chain now uses Jev 1.16 for classification and prompt `m4-v2` for Gemini summaries (see below). Costs use OpenRouter list prices and reported token usage; failed attempts also incur cost.

| Model                                       | Price per 1M (in / out) | Valid | Notes                                                                                                                                | Measured cost (3 stories)  |
| ------------------------------------------- | ----------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------- |
| `google/gemini-2.5-flash-lite`              | $0.10 / $0.40           | 3/3   | Selected for summaries. Good topic choices (Climate & Environment, Technology, Technology), concise summaries, low output tokens     | $0.00163 (~$0.00054/story) |
| `openai/gpt-4.1-nano`                       | $0.10 / $0.40           | 3/3   | Reliable format, but two topic-level misclassifications (World/Conflicts and World/Diplomacy)                                        | $0.00186 (~$0.00062/story) |
| `deepseek/deepseek-v3.2`                    | $0.26 / $0.38           | 3/3   | Strong classification and summaries, about 3× the chosen model's cost                                                                | $0.00508 (~$0.00169/story) |
| `openai/gpt-oss-20b`                        | $0.03 / $0.13           | 2/3   | Failed Guardian with an empty summary; reasoning overhead drove output tokens up; one classification fell back to the source default | $0.00124 (~$0.00041/story) |
| `qwen/qwen3-30b-a3b-instruct-2507`          | $0.09 / $0.30           | 2/3   | Verge summary remained 261 chars after repair                                                                                        | $0.00133 (~$0.00044/story) |
| `mistralai/mistral-small-24b-instruct-2501` | $0.05 / $0.08           | 1/3   | Two summaries exceeded the 240-char/120-char limits after repair                                                                     | $0.00052 (~$0.00017/story) |

`google/gemini-2.5-flash-lite` was selected as the summary model because it was the lowest-cost single-chain model that passed every format/length check on the trial and produced sensible topic assignments and faithful, concise summaries. At the time of that evaluation the queue had 575 pending candidates, which the measured rate put at roughly $0.31 of inference cost for the sample.

Classification now uses `typesafe/jev-1.16` through OpenRouter's Decisions API. Jev is a typed decision model priced at **$0.021/M input, $0/M output tokens**; it chooses one subtopic from a `choice` question whose criteria are the active taxonomy. On the 19-story validation set the Jev chain published **19/19**: 15 direct Jev choices and 4 low-confidence source-default fallbacks. Its labels matched or improved on Gemini's (for example, the Verge Big Tech-policy story → AI / Policy & Safety, the South African motorsport story → Sports, the outback dog story → Lifestyle). Jev used about 3,320 input tokens and 670 output tokens per story (~$0.00007 classification cost per story); Gemini's summaries used ~33,800 input and ~2,530 output tokens across the 19 (~$0.0044), for roughly **$0.00030/story total** (about $0.17 for 575 stories).

After the first natural batch exposed two topic-level misclassifications (a Nigeria story under India and an Australian human-interest story under Local News), the chat classifier prompt was tightened in `m4-v2` (India only for stories about India, Local News scoped to the home region, source fallback as the default for ambiguous stories, subject-domain rules). All 19 stories that Gemini had published were reset and reprocessed; 19/19 returned `ready` before the final switch to Jev classification.

**Google News links (resolved):** `ingest-feeds` now resolves Google News RSS links to the publisher URL during ingestion (redirect follow plus batchexecute decoding of the interstitial signals) and skips candidates it cannot resolve, so the worker no longer sees `news.google.com/rss/articles/...` URLs that `robots.txt` disallows. Existing Google News rows can be rewritten and requeued with `npm run resolve:google [-- --dry-run]`.

## Project layout

```
src/app/                       App Router: feed, auth, onboarding, settings, saved list, story page, auth handler
src/components/auth/           Auth shell and sign-in/sign-up/forgot/reset forms
src/components/layout/         Header, brand, account menu, sign-out button, coming-soon page
src/components/topics/         Topic picker used by onboarding and settings
src/components/ui/             shadcn-generated components
src/components/providers.tsx   Appwrite SSR provider (session cookie + TanStack Query)
src/lib/appwrite/              Server/read clients, auth server helpers, public config, IDs
src/lib/auth/                  Safe redirect and auth error mapping helpers
src/lib/preferences/           Selection rules, Local News regions, server guards, save actions, unit tests
src/lib/bookmarks/             Bookmark action/queries, ready-story join, helpers + tests
src/lib/share/                 Story share URLs, Web Share/clipboard fallback + tests
src/lib/cache/                 TTL promise cache + tests
src/lib/rate-limit.ts          Fixed-window per-IP limiter + tests
src/lib/stories/               Feed query, preference expansion, query params, DTO types, story lookup, tests
src/components/feed/           Feed client, story card action rail, overlay header
src/components/saved/          Saved stories list with remove/empty state
src/app/api/feed/route.ts      Cursor-paginated feed API
src/lib/taxonomy/              Active taxonomy query
src/proxy.ts                   Auth guard for /onboarding, /settings, and /saved
src/lib/env-schema.ts          Zod env schemas (shared)
src/lib/env.ts                 server-only env accessor
functions/ingest-feeds/        RSS/Google News/Hacker News ingestion Function
functions/process-stories/     Extract, classify, summarize, and publish stories Function
tests/unit/ingest-feeds.test.ts  Feed parser, adapter, and normalization tests
tests/unit/process-stories.test.ts  LLM chain, extraction, validation, and worker tests
tests/fixtures/feeds/          Offline RSS, Atom, Google News, and Hacker News fixtures
scripts/appwrite-schema.ts     Declarative TablesDB schema
scripts/setup-appwrite.ts      Idempotent provisioner
scripts/seed-taxonomy.ts       Idempotent taxonomy upsert
scripts/seed-data/taxonomy.ts  Curated 15-topic / 61-subtopic seed
scripts/seed-sources.ts        Idempotent source upsert
scripts/seed-data/sources.ts   Google News / Hacker News / RSS source mix
scripts/seed-stories.ts        Idempotent ready fixture story upsert
scripts/seed-data/stories.ts   20 development fixture stories
scripts/ingest-feeds.ts        Local manual ingestion runner
scripts/reprocess-stories.ts   Admin reset of stories back to pending
scripts/resolve-google-stories.ts  Backfill Google News story URLs to publisher links
scripts/check-env.ts           Runtime env check
HANDOFF.md                     Current status, issue history, and pending work
PLAN.md                        Product + engineering plan
DESIGN_SYSTEM.md               Visual tokens, typography, components and UI rules
```

## Plan

See [PLAN.md](./PLAN.md) for scope, data model, Functions, LLM chain, UI, milestones, and the OpenRouter/free-source details.
