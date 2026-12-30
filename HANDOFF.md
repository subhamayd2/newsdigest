# News Digest — Handoff

**As of:** 2026-12-30
**Repository:** [github.com/subhamayd2/newsdigest](https://github.com/subhamayd2/newsdigest) — `master` is the local and default branch
**Appwrite project:** `6b3368560037c4ad31a5` at `https://sgp.cloud.appwrite.io/v1`, database `news_digest`
**Current state:** M0–M6, M8, and M9 are complete; both backend Functions and the Appwrite Site are deployed; M7 remaining hardening/QA items are next
**Models:** classification `typesafe/jev-1.16` (OpenRouter Decisions API); summaries `google/gemini-2.5-flash-lite` (OpenRouter Chat Completions)

## 1. What we have done so far

### M0 — Foundations

- Scaffolded Next.js 16 (App Router, TypeScript), Tailwind CSS v4, and shadcn/ui (Base UI).
- Added `.env.example`, lazy Zod environment validation (`src/lib/env-schema.ts`, `src/lib/env.ts`), and Appwrite SDK clients.
- Built the declarative TablesDB schema and idempotent provisioner: `scripts/appwrite-schema.ts`, `scripts/setup-appwrite.ts`.
- Default tables: `topics`, `subtopics`, `sources`, `stories`, `preferences`, `bookmarks`.

### M1 — Auth

- Implemented Appwrite Auth through the official `@appwrite.io/react` Next.js SSR integration:
  - `/login`, `/signup`, `/forgot-password`, `/reset-password`.
  - SSR auth handler at `src/app/api/appwrite/[...appwrite]/route.ts`.
  - Session provider and server helpers (`getCurrentUser` / `requireUser`).
  - Route protection in `src/proxy.ts` for `/onboarding`, `/settings`, and `/saved`; signed-in users without completed onboarding are sent to `/onboarding`.
- Added inline errors, account menu, and sign-out.
- Working local test account from the user (`test@gmail.com`) is still in Appwrite; do not delete it or its preferences.

### M2 — Onboarding, settings, and preferences

- Seeded 15 topics and 61 subtopics with descriptions and keywords (`npm run seed:taxonomy`).
- Built the shared topic picker used by `/onboarding` and `/settings`: onboarding selects 1–5 topics (sixth blocked); Settings has no 5-topic cap so readers can follow more topics later. Optional subtopic narrowing; continue/save disabled until valid.
- Added the preference Server Action with active-only ID validation, deduplication, whole-topic vs narrowed-subtopic storage, and owner-scoped rows.
- Added onboarding guards and preference selection unit coverage.
- Settings also stores the reader's Local News region (device location via geolocation + reverse geocode, or city autocomplete via Open-Meteo; All India default) in `preferences.localRegion` / `localRegionLabel`; preferences are cached 10s per instance with invalidation on save/region change.

### M3 — Ingestion

- Seeded 55 active free sources: 23 Google News (topic feeds, an All India local feed, and 8 metro city feeds), 2 Hacker News Algolia, and 30 direct RSS/Atom feeds across general news, India/local, business, personal finance, health, science, climate, sports, entertainment, education, lifestyle, and technology. Sources can set `region` and `itemLimit`; reader-selected cities also create generic on-demand city source profiles at runtime.
- Each source has a valid `defaultSubtopicId`; low-frequency sources can set `maxAgeHours` (React HN uses 720h, HackerRank blog uses 1440h).
- Implemented `functions/ingest-feeds` with RSS/Atom, Google News, and Hacker News Algolia adapters; URL canonicalization and SHA-256 deduplication; excerpt/image extraction; per-source isolation; rate-limit cooldown; structured logs.
- Deployed `ingest-feeds` hourly in Appwrite with `rows.read` / `rows.write` scopes, a 120-second timeout, and a prebuilt Node 22 bundle.
- Added `scripts/ingest-feeds.ts` / `npm run ingest:feeds` for local single-source or full runs.
- Seeded 20 development fixture stories across all 15 topics for feed UI work (`npm run seed:stories`).

### Design system

- Established and applied the “night editor’s desk” visual system: ink/paper palette, scarce ember accent, Fraunces display type, Geist UI type, paper digest card and story rail. The contract lives in `DESIGN_SYSTEM.md` and `src/app/globals.css`.

### M4 — LLM chain

- Implemented `functions/process-stories` with:
  - **Extraction:** robots.txt check, 15-second fetch timeout, Readability via jsdom, `og:image` capture, 300-character minimum, fallback to the feed excerpt when it is at least 300 characters, SHA-256 content hash. Full article bodies are never stored.
  - **Classification:** Jev 1.16 `choice` question through OpenRouter’s `/api/v1/decisions` endpoint, with the active 61 subtopics as criteria and product rules in the question instructions. Invalid, refused, or low-confidence choices fall back to the source’s default subtopic.
  - **Summarization:** Gemini 2.5 Flash Lite via Chat Completions with JSON-object mode, temperature 0.1, 1200 max output tokens, strict Zod validation (TLDR ≤ 240 chars; 2–3 key points ≤ 120 chars each; no empty/duplicate points), and one repair attempt. Summary failure becomes a permanent story failure.
  - **Queue handling:** claim via `pending → processing → ready/failed/pending`; attempts; stale-lock reclaim after 10 minutes; backoff of 1/5/15/60 minutes; max 5 attempts; 150-second per-run processing budget; concurrency 3; batch size 80 (raised from 40 on 2026-12-30).
  - **Fail-fast config errors:** OpenRouter auth/credit/model errors stop further LLM work and release the current story without consuming an attempt.
  - **Observability:** structured per-story and run logs with `classificationModel`, split classification tokens, total tokens, duration, attempts, content source, classification source, classification confidence, and error codes. Published stories store `classificationConfidence` (Jev 0–1, including source-default fallbacks); local-news classifications from untagged sources are stored with `region: india`.
  - **Extraction resilience:** 401/403 article fetches retry once with a browser-compatible user agent and `Accept-Language: en-IN`; robots.txt is still respected and fallbacks remain unchanged. Local News classification instructions are scoped to "the source's region".
- Added `scripts/reprocess-stories.ts` / `npm run reprocess:stories` to reset selected stories (`--ids=…` or `--source-id=…`, optional `--limit`, `--dry-run`) back to `pending` and clear generated fields.
- Deployed `process-stories` hourly with `rows.read` / `rows.write` scopes, a 300-second timeout, and Appwrite env variables for database IDs, `APPWRITE_ENDPOINT`, `LLM_PROVIDER=openrouter`, `LLM_MODEL`, `LLM_CLASSIFY_MODEL`, `LLM_API_KEY` (secret), and the processing limits. Latest deployment: `6b347d47f31d40f6cc6d` (`PROCESS_BATCH_SIZE=80`, config accepts up to 200).
- Model selection and live validation:
  - Six cheap chat models were evaluated as a single chain on three representative stories: a Guardian Environment ecocide feature, a Verge Big Tech-policy guide, and a Hindu Business quantum-computing story.
  - `google/gemini-2.5-flash-lite` was selected for summaries at $0.10 / $0.40 per 1M input/output tokens; it passed 3/3 and measured about $0.00054/story in the single-chain comparison.
  - `qwen3-30b`, `gpt-oss-20b`, and `mistral-small` failed format/length constraints; `gpt-4.1-nano` and DeepSeek V3.2 were more reliable but misclassified or cost more.
  - Classification was split to Jev 1.16 at $0.021/M input and $0/M output. On a 19-story validation set, the Jev chain published **19/19** stories: 15 direct Jev choices and 4 low-confidence source-default fallbacks.
  - Jev used about 3,320 input tokens and 670 output tokens per story (~$0.00007 classification cost/story); Gemini summaries used about 33,800 input and 2,530 output tokens across the 19-story run. Measured combined cost was roughly **$0.00030/story** (~$0.17 for 575 pending stories at the time of validation).
- Verified format, tests, typecheck, lint, both Function typechecks, schema setup, seed dry-runs, env check, and production build. Current test suite: **76 passing tests**.

### Repository and documentation

- Initialized Git in the project and added `origin https://github.com/subhamayd2/newsdigest.git`; default branch is `master`.
- Initial commit: `1ec21dd` — `feat: initial News Digest app through M4 (auth, onboarding, ingestion, LLM processing)`; subsequent milestones and fixes are committed on `master`.
- `.env.local`, `node_modules`, generated Function bundles, and other build artifacts are ignored. Only placeholder values exist in the committed `.env.example`. The project-specific `.dsh`/`.opencode` skill folder was removed; the global `unslop` skill remains.
- Dev server was run on port **3100** because port 3000 was occupied in this environment:
  `npm run dev -- --port 3100`.

### Live state at 17:23 UTC (initial M4 snapshot; kept for history)

- **Sources:** 47 active / 47 total.
- **Stories:** 809 total — **71 ready**, **626 pending**, **112 failed**.
  - Ready: 20 fixtures + 51 LLM-processed; by source kind: 44 RSS, 7 Hacker News Algolia, 20 fixtures.
  - Pending: 493 RSS, 117 Google News, 16 Hacker News Algolia.
  - Failed: 110 `robots_disallowed`, 1 `invalid_output`, 1 `article_unavailable`.
- Both `ingest-feeds` and `process-stories` are enabled on hourly Appwrite schedules (Appwrite’s current plan minimum is 60 minutes). Counts change as those jobs run.

### Live state (2026-12-30)

- **Sources:** 62 active (55 seeded + 7 on-demand city sources created from reader preferences: Kolkata civic/police/city and Jaipur main/civic/police/city).
- **Stories:** 564 ready, 664 pending, 0 processing, 456 failed (counts move hourly).
- **Functions:** `ingest-feeds` deployment `6b34dd536adec77e5a56` (preference-based YouTube topic sources), `process-stories` deployment `6b34de14e70329fa7e78` (YouTube title + fetched/feed description extraction); hourly schedules, `PROCESS_BATCH_SIZE=80`.
- **Quality:** 87 passing tests; lint, typecheck, and production build green.

### M5 — Reels feed (2026-12-30)

- Added `src/lib/stories/`:
  - `queries.ts` (`server-only`) — shared ready-story query for Top Stories (all ready, newest first) and For You (expands followed topics to active subtopics, unions narrowed subtopic follows, dedupes, filters to `ready`, newest first); cursor paging via Appwrite `Query.cursorAfter`; DTO mapping with taxonomy topic/subtopic names.
  - `selection.ts` — pure preference-expansion rules; `selection.test.ts` covers whole topics, narrowed subtopics, union/dedupe/unknown IDs, empty selection.
  - `params.ts` — Zod validation for feed query params (`view`, `cursor`, `limit` 1–20, default 10).
  - `types.ts` — `FeedStory`, `FeedPage`, `FeedView` DTO types.
- Added `src/app/api/feed/route.ts`: `GET /api/feed?cursor=&limit=&view=`; anonymous requests get Top Stories; signed-in onboarded users default to For You; personalized responses return `Cache-Control: private, no-store`, Top Stories return `public, s-maxage=60, stale-while-revalidate=300`; malformed params return 400.
- Replaced `/` landing with the feed (`src/app/page.tsx`, `FeedExperience`): SSR initial page, signed-in readers without completed onboarding redirected to `/onboarding`, signed-out visitors get Top Stories. Loading fallbacks (`app/loading.tsx`, `settings/loading.tsx`) cover navigation.
- Added `src/components/feed/`:
  - `feed.tsx` client scroller: `h-dvh` scroll-snap mandatory column, infinite scroll via `IntersectionObserver` (root scroller, 1200px lookahead), concurrent-request guard, ID dedupe merge, loading/error-with-retry/end/empty states (personalized empty state offers Settings and Top Stories actions).
  - `story-card.tsx`: full-bleed background image with neutral ink fallback on missing/failed load, bottom ink gradient, topic/source/relative-time metadata, Fraunces headline, TLDR, semantic key-point list, external "Read full story" link, AI-summary disclosure, story-rail position indicator, short-screen (`max-height:700px`) type/spacing tweaks; relative time is hydration-safe and updated client-side.
  - `feed-header.tsx`: overlay brand, For you / Top URL-backed switch for signed-in readers, Settings and Saved icon links, account menu; signed-out sign-in/sign-up actions.
  - `feed-experience.tsx`: client shell with cached view switching + intent-only prefetch (no mount double fetch), bookmark/share actions, sign-in save prompt, desktop centered column; wheel/mouse-drag/inertial/touch navigation and pull-to-refresh live in `feed.tsx`.
- Keyboard: ↑/↓ and j/k scroll one card when focus is not in an input; respects `prefers-reduced-motion`.
- Verified against live Appwrite data: `/api/feed` paging has no duplicates; browser run loaded 84 ready stories across pages with 84 unique cards and the end card; 360×640 iframe check confirmed card content fits one viewport (533px content in 640px card) and header has no overflow; console clean.
- Tests/quality: 76 passing tests, lint, typecheck, and production build green. Note: uses plain `<img>` for hotlinked publisher images (next/image optimizer bypassed, failed loads fall back to ink) and calls `await connection()` in `src/app/page.tsx` so Appwrite network reads always run at request time under Cache Components.
- Remaining for M5: manual real-device check on iOS Safari and Android Chrome.

### Google News fix (2026-12-30)

- `functions/ingest-feeds/src/fetch.ts` now resolves Google News links to publisher URLs even when Google serves the HTML interstitial: it follows direct redirects, then exchanges the page's `data-n-a-id` / `data-n-a-ts` / `data-n-a-sg` signals through Google's batchexecute endpoint (`Fbv4je` / `garturlres`). Unresolved links are skipped in the adapter instead of being inserted as pending candidates.
- Added `scripts/resolve-google-stories.ts` / `npm run resolve:google` (`--dry-run` supported) to rewrite existing Google News story rows to publisher URLs and requeue them as `pending`.
- Backfill run against Appwrite: 242 Google News rows (120 failed, 122 pending), 242 resolved, 231 updated with 0 errors. The 11 duplicate leftovers (4 within the batch, 7 already present as publisher stories) were later deleted.
- Test suite is now **76 passing tests** (includes M5 preference-expansion and Local News region tests).
- **Deployed:** initial fix deployed in `6b33fe39810252849647`; current `ingest-feeds` deployment `6b34103eab12494db910` includes Google link decoding plus generic on-demand city sources.

## 2. Issues we had and their solutions

| Issue                                                                                                                                      | Solution reached                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Next.js 16 + Appwrite auth forms could submit before hydration and behave differently during SSR                                           | Auth forms use `method="post"` and stay disabled until hydrated via `src/lib/hooks/use-hydrated.ts`; feedback/errors are inline; the official Appwrite SSR handler is used.                                                                                                                                                                      |
| Reddit’s unauthenticated RSS endpoints returned 404/429 from both local and Appwrite Cloud networks                                        | Removed all Reddit sources and candidates, dropped the `reddit` schema kind, and replaced the coverage with Hacker News Algolia plus additional direct RSS publishers.                                                                                                                                                                           |
| Several publisher feeds were blocked or rate-limited (Indian Express 403, Guardian intermittent 403, Google News bursts of 429)            | Added per-source isolation and a rate-limit cooldown; replaced persistently blocked Indian Express feeds with The Hindu/Mint sections; kept Guardian as best-effort; Google News enters cooldown on 429.                                                                                                                                         |
| Unresolved Google News RSS links cannot be processed                                                                                       | **Fixed and deployed 2026-12-30.** `resolveGoogleNewsUrl` follows redirects and decodes Google's HTML interstitial through the batchexecute endpoint; the adapter skips unresolved links instead of inserting them. `npm run resolve:google` rewrote 231 existing rows to publisher URLs and requeued them; the 11 duplicates were deleted.      |
| Kolkata city feed produced almost no ready City stories                                                                                    | Fixed by targeted city queries (`<city> (local OR city OR civic OR police OR municipal) news when:2d`), per-source `itemLimit` (20 main / 12 variants), generic 4-profile city sources created on demand for any selected city, and extractor 401/403 UA retry. Kolkata City ready stories went 2 → 4 → 14.                                      |
| Settings navigation hung for ~1s on entry                                                                                                  | Added 5-minute taxonomy cache, parallelized auth/preferences + taxonomy reads, parallelized bookmarks + feed reads, and loading skeletons; loading UI appears ~40ms.                                                                                                                                                                             |
| Save prompt stayed visible after signing in                                                                                                | Prompt closes on auth link click and is rendered only while `!signedIn`; pending bookmark auto-save still runs after login.                                                                                                                                                                                                                      |
| Choosing a low-cost model failed on format for the cheapest candidates                                                                     | Ran a six-model comparison. gpt-oss-20b returned an empty summary on one story; Mistral-small and qwen3 exceeded the 240/120-character limits after repair; gpt-4.1-nano passed format but misclassified two stories. Gemini 2.5 Flash Lite was selected for summaries.                                                                          |
| Classification errors with chat models (e.g., a Nigeria story classified under India; an Australian human-interest story under Local News) | Tightened the chat classifier prompt to `m4-v2` (India only for India stories; Local News scoped to the product’s home region; source fallback default; subject-domain rules), then moved classification to Jev 1.16, a typed decision model. Jev produced 15 direct choices and 4 safe source-default fallbacks on the 19-story validation set. |
| Confusion between Jev Router and the Jev decision model                                                                                    | `typesafe/jev-router` is a router that picks chat models; it was not used. The deployed classifier is `typesafe/jev-1.16` via OpenRouter’s Decisions API (`/api/v1/decisions`).                                                                                                                                                                  |
| Appwrite Function schedule minimum is longer than desired                                                                                  | Appwrite’s current plan enforces a 60-minute minimum, so both Functions run hourly. The processing worker uses batch 80 (raised from 40 on 2026-12-30), concurrency 3, and a 150-second run budget inside the 300-second timeout.                                                                                                                |
| Function environment variables are project-wide, so IDs collided with `ingest-feeds`                                                       | Recreated `process-stories` variables under unique IDs (`process-database-id`, `process-stories-table-id`, etc.). Only keys matter on the Function; values and secrets are not in the repo.                                                                                                                                                      |
| Hosted Appwrite MCP rejects local upload paths for Function deployments; a larger inline base64 bundle was rejected                        | Deploy with inline base64 tar.gz from the Appwrite MCP. Keep the production bundle small: prebuild a minified esbuild bundle, tree-shake the unused chat classifier for the Jev-only build, use an optimized deterministic tar and zopfli gzip. The Jev-only bundle was 12,176 base64 characters and deployed successfully.                      |
| Setup API key cannot manage Functions                                                                                                      | `APPWRITE_SETUP_API_KEY` has database/rows scopes but no `functions.read/write`; Function deployments and env changes go through the Appwrite Console or the connected Appwrite MCP, not local setup scripts.                                                                                                                                    |
| A URL-encoded model slug (`openai%2F...`) reached the Function undecoded                                                                   | Query values are now safely URL-decoded, and raw `/` slugs are also accepted by the model allowlist.                                                                                                                                                                                                                                             |
| Worker timestamps/backoff could use the run start time rather than the actual completion/failure time                                      | Per-story timestamps now use an injectable clock for claims, completion, and failure; backoff is from failure time. A 150-second run budget stops claiming new stories so in-flight work fits the 300-second Function timeout.                                                                                                                   |
| Some model outputs were subtly malformed or over length; some LLM calls failed transiently                                                 | One repair pass for summaries; strict Zod validation before publishing; 1/5/15/60-minute retries; config/account errors fail fast without consuming attempts; stale processing locks are reclaimed after 10 minutes.                                                                                                                             |
| LLM outputs and provider usage were not sufficient for cost estimation without splitting stages                                            | Per-story logs now record classification model and classification input/output tokens separately; summary tokens are derived from the total. The DB stores combined `llmInputTokens`/`llmOutputTokens` and `llmModel` (summary model).                                                                                                           |
| Repository had no Git history                                                                                                              | Initialized Git, added the GitHub origin, committed all project files on `master`, and verified GitHub’s default branch is `master`. `.env.local` and local agent state are ignored.                                                                                                                                                             |
| Local port 3000 was occupied                                                                                                               | Use `npm run dev -- --port 3100` in this workspace (README quick start still shows the default 3000).                                                                                                                                                                                                                                            |
| Password-reset email delivery needs an email/SMTP provider                                                                                 | Not configured/confirmed yet; the auth code exists, but Appwrite email/SMTP setup is still required for real password-reset delivery.                                                                                                                                                                                                            |

## 3. Completed milestones and what is pending

### M6 — Saves and sharing (2026-12-30)

- Added `src/lib/bookmarks/`: pure helpers (`isValidStoryId`, `orderBookmarkedStories` orphan-safe join + tests), server queries (`getBookmarkedStoryIdsForUser`, `getSavedStoriesForUser`), and `setBookmark` Server Action (session-derived user, ready-story validation, idempotent owner-scoped create/delete, `revalidatePath` for `/`, `/saved`, `/story/[id]`).
- Feed cards now have a right action rail: bookmark toggle (optimistic ember fill, toast, idempotent server call) and share (Web Share API with clipboard fallback). Signed-out bookmark taps open a sign-in prompt, persist the intended story in `localStorage`, and auto-save it after sign-in/onboarding.
- Saved state is SSR-hydrated on `/` (`initialBookmarkedIds`) and passed through `FeedExperience` → `Feed` → `StoryCard`; toasts added via global `<Toaster />`.
- Replaced the `/saved` placeholder with a protected saved-stories list (`SavedStoriesList` client component): newest-saved-first, TLDR preview, Read original/Open story links, optimistic remove with rollback + toast, and empty state. Added `getReadyStoriesByIds` / `getReadyStoryById` in `src/lib/stories/queries.ts`.
- Added `/story/[id]` public shareable page: paper digest card with image, TLDR, key points, source/date, AI-summary disclosure, Read original / Open in feed / Back to feed links, canonical + Open Graph/Twitter metadata, and `notFound()` for unknown/non-ready IDs.
- Verified live with a temporary signed-in test user (cleaned up afterwards): bookmark toggle + toast, pending bookmark auto-save after login, `/saved` list + remove + empty state, `/story/[id]` render + metadata + 404; lint, typecheck, build green. Test suite: **76 passing tests**.
- Remaining: manual device QA for M5/M6 still recommended (not done yet).

### M8 — Scale and caching (2026-12-30)

- **Taxonomy cache:** `getTaxonomy` now keeps a 5-minute per-instance TTL cache with in-flight dedupe (no two Appwrite `listRows` calls per feed/settings request).
- **Top Stories cache:** `getCachedTopFeedPage` caches Top pages for 60s per instance via `TtlPromiseCache`; `/api/feed?view=top` skips auth and serves `public, s-maxage=60, stale-while-revalidate=300`; `/` uses the cached Top page for visitors and signed-in Top mode; For You stays `private, no-store`.
- **Prefetch reduction:** removed the blind mount prefetch in `FeedExperience`; the inactive For you/Top view is prefetched only on pointer-enter/focus intent. Verified 0 `/api/feed` calls on signed-in feed mount (was 1 extra).
- **Rate limiting:** added fixed-window per-IP limiters (`src/lib/rate-limit.ts`): `/api/feed` 120 req/min/IP, `/api/appwrite` 30 req/min/IP, returning `429` with `Retry-After`; verified 429s at the thresholds.
- **For You query/indexing:** feed cursors are now opaque encoded tokens (`src/lib/stories/cursor.ts`); `getFeedPage` splits non-local subtopics from regional Local News streams and merges them deterministically instead of scanning up to 10×100 rows. Added Appwrite index `stories.status_subtopic_region_published` and backfilled 44 existing local-news stories to `region: india`; worker tags new local-news classifications from untagged sources with `region: india` (deployed `6b347d47f31d40f6cc6d`). Verified mixed-stream For You pagination (83 unique stories, 14 Local News + 69 Technology, sorted, no duplicates) and Top pagination (300 unique, no duplicates).
- **Load test (local dev, 50 concurrent requests):** initial For You p50 2008ms / p95 3438ms / 0 errors; Top (cached) p50 73ms / p95 102ms / 0 errors. After preferences cache TTL: For You p50 1819ms / p95 2757ms / 0 errors; Top p95 237ms / 0 errors. Warm reads per request: ~3 (auth, stories, optional second stream) with preferences cached; Top cache hits 0 DB reads.
- **Review follow-ups fixed:** bounded `TtlPromiseCache` (200 entries) and rate-limit buckets (10k); IP resolution uses the rightmost `X-Forwarded-For` hop by default with optional `CLIENT_IP_HEADER` override (for Appwrite Sites/proxies); dual-stream merge extracted to `src/lib/stories/merge.ts` with stable tie handling and unit tests; preferences cached 10s per instance with invalidation on every save/update; fixture seeds carry `region: india`; worker local-news region test added.
- **Known limitations:** in-memory caches and rate-limit buckets are per process (no Redis available; Appwrite Sites may run multiple instances); For You p95 is still ~2.8s at 50 concurrent due to Appwrite session validation; verify whether Appwrite Sites appends/normalizes `X-Forwarded-For` and set `CLIENT_IP_HEADER` if needed.
- Tests: **76 passing** (cache, cursor, merge, rate-limit, worker-region tests); lint/typecheck/build green.

### YouTube topic sources (2026-12-30)

- No channel seeding: `ingest-feeds` derives YouTube sources from the curated topics readers already follow (`preferences.topicIds` + parents of `preferences.subtopicIds`, resolved via the active topics/subtopics tables).
- Creates/reuses `youtube-<topicId>` Google News sources (`site:youtube.com <Topic Name> when:2d`, `itemLimit=4`, kind `google_news`, YouTube site URL, first subtopic as classifier fallback); deactivates YouTube topic sources nobody follows. Skips source management if preferences or taxonomy reads fail.
- `process-stories` fetches the YouTube watch page for `shortDescription` / meta description and `og:image`, falling back to feed title/description when the fetch fails. No transcript extraction.
- Verified live after deploy: manual `sourceId=youtube-technology` run created 6 sources for the test account's followed topics (`youtube-ai`, `youtube-entertainment`, `youtube-local-news`, `youtube-science`, `youtube-startups`, `youtube-technology`), ingested 4 `youtube-technology` stories, and processed one to `ready` (Technology / Cybersecurity, Jev confidence 1.0).
- **Deployed:** `ingest-feeds` `6b34dd536adec77e5a56`, `process-stories` `6b34de14e70329fa7e78`; tests **87 passing**.

### YouTube RSS support (2026-12-30)

- YouTube channel Atom feeds (`https://www.youtube.com/feeds/videos.xml?channel_id=...`) can be added as normal `kind: "rss"` sources; no schema change needed.
- `parseFeed` now reads `media:group/media:title` and `media:description` from Atom entries (falling back to item title/description), keeping description as `rawExcerpt` and thumbnail as `imageUrl`.
- `process-stories` detects YouTube watch/short URLs and builds content from title + description without fetching the video page or robots.txt; thin entries (<40 chars) fail as `insufficient_content`. No transcript extraction yet.
- Tests: YouTube Atom fixture parsing in `tests/unit/ingest-feeds.test.ts` and YouTube extraction in `tests/unit/process-stories.test.ts`; suite is **85 passing**.
- **Deployed:** `ingest-feeds` `6b34dbb1e6c5127d35d4`, `process-stories` `6b34dbe5cd9045ffadd4`.

### Appwrite Sites deployment (2026-12-30)

- Created Appwrite Site `newsdigest` (`News Digest`) with framework `nextjs`, adapter `ssr`, build runtime `node-22`, install `npm install`, build `npm run build`, output `.next`, timeout 30s, Web Analytics **off**.
- Public URL: **https://newsdigest-6b336856.appwrite.network** (public site rule; active deployment `6b348c6601c8bb01890b`). Appwrite-generated deployment preview domains remain preview-protected.
- Site scopes for the per-request ephemeral key: `rows.read`, `users.read`, `users.write`, `sessions.write`. Site variables: `NEXT_PUBLIC_APPWRITE_ENDPOINT`, `NEXT_PUBLIC_APPWRITE_PROJECT_ID`, `NEXT_PUBLIC_APP_URL`, `APPWRITE_DATABASE_ID`, table IDs, and `CLIENT_IP_HEADER=x-appwrite-client-ip`; no long-lived `APPWRITE_API_KEY` is stored on the site.
- App server now uses the `x-appwrite-key` request header (ephemeral site key) for Appwrite reads and auth handlers, falling back to `APPWRITE_API_KEY` locally; `APPWRITE_API_KEY` is optional in env validation. `getReadTablesDB()` is async and creates a per-request client on Sites.
- Redeploys can be triggered through the Appwrite Console/API from the public GitHub repo (`subhamayd2/newsdigest`, branch `master`); environment-variable changes require a redeploy to take effect.
- Smoke-tested on the public URL: home 200, `/login` 200, `/signup` 200, `/api/feed?view=top` 200 with rate-limit header, `/story/[id]` 200 with canonical URL on the production domain, invalid sign-in returns expected 401 JSON through the auth handler, `/settings` redirects to `/login?next=%2Fsettings`.

### M9 — User-defined interests (2026-12-30)

- **Schema:** applied live via `npm run appwrite:setup`: new `interests` table (`slug`, `label`, `query`, `sourceId`, `status`, `createdBy`, `createdAt`, `updatedAt`; unique `slug`, key `status`+`createdAt`; public read + authenticated create, row security with row read-any); `sources.interestSlug`; `stories.interestSlug` + index `status_source_published`; `preferences.customInterestSlugs` string[].
- **Server logic:** `src/lib/interests/validation.ts` (slug canonicalization, allowed charset, URL/blocklist/length rejection, no per-user cap, global active cap 50), `queries.ts` (60s active cache + slug lookup), `actions.ts` (`createOrGetInterest` via session client, unique-slug race fallback, per-user rate limit, cache clear/revalidate). `savePreferences` accepts and validates `customInterestSlugs` separately from curated topics; onboarding still requires 1–5 curated topics and custom interests do not count toward that limit (no per-user cap; global active cap 50 bounds sources). Cross-process cache miss falls back to a direct lookup before rejecting a newly created interest.
- **Ingestion:** `ingest-feeds` reads preferences (paginated) and active `interests`, creates/reactivates one shared Google News source per followed active interest (`interest-<slug>`, query `<label> when:2d`, `itemLimit=8`, neutral fallback `world-geopolitics`), links `interests.sourceId`, copies `interestSlug` onto stories, deactivates sources for unfollowed/disabled interests, and paginates active sources. Deployed as `6b3487252bd8c7a589eb`.
- **Feed/DTO/UI:** For You merges a third custom-interest stream queried by followed interest source IDs (`status_source_published`), opaque cursor extended to `{a,b,c}`, `mergeFeedStreams` dedupes story IDs globally and advances skipped cursors; Top skips disabled-interest stories; `FeedStory.interestName` renders as the card chip (card, saved list, story page). Onboarding/Settings add `CustomInterestsEditor` with suggestions, chips, no limit counter, and explicit copy that custom interests are extra and do not count toward the 1–5 desks.
- **Verified live (temporary user/rows, cleaned up):** session user created an `interests` row and preference; deployed `ingest-feeds` created `interest-formula-1`, linked the interest, and inserted 8 stories with `interestSlug: formula-1`; a temporary ready story appeared in For You pagination (72 unique, sorted, no duplicates across 4 pages) with `interestName: Formula 1`. All temporary stories, sources, interests, preferences, and account were deleted afterwards; `test@gmail.com` and its preferences were untouched.
- **Tests:** 83 passing (interest label/slug validation, 3-stream cursor/merge/dedupe, ingestion custom-source creation/deactivation/story tagging); lint, typecheck, function typecheck, and production build green.

### Next milestone: M7 — Hardening and deploy (Appwrite Sites deployed)

- Done: Next.js app deployed to Appwrite Sites at https://newsdigest-6b336856.appwrite.network; ephemeral site key scopes configured; `CLIENT_IP_HEADER=x-appwrite-client-ip` set; production smoke tests passed.
- Remaining: responsive/accessibility/performance QA matrix; error boundaries; metadata/robots; production custom domain (if wanted); configure SMTP for password reset; document runbook and deployment workflow.

### Product/data follow-ups

- **Google News handling:** resolved; publisher-link decoding deployed, unresolved links skipped, duplicates removed.
- **Backlog and throughput:** the worker processes up to 80/hour (batch size raised, config max 200) with a 150-second run budget; ingestion adds candidates hourly. Watch the queue backlog, run manual batches when needed, and consider pruning/expiry for stale candidates.
- **Jev classification monitoring:** 4 of 19 Jev classifications used the source-default fallback. Spot-check labels (for example, disaster/concert stories can map to Entertainment/Music) and consider tuning the confidence threshold or Jev instructions. `classificationConfidence` is now stored on each published story (including source-default fallbacks) and logged per story (deployed in current `process-stories` deployment `6b347d47f31d40f6cc6d`); schema column `stories.classificationConfidence` (double, 0–1) was provisioned.
- **Classification provenance:** `stories.llmModel` stores the summary model (Gemini); the Jev classification model and Jev token counts exist in Function logs but not as story columns. Confidence is now stored; consider adding `classificationModel` (and optionally split token counts) for easier audits.
- **Prompt/chain versioning:** stored `promptVersion` remains `m4-v2`; Jev classification is configured separately by `LLM_CLASSIFY_MODEL` and is not versioned independently in the DB. Consider bumping/versioning the chain when classification logic changes.
- **Legacy classifier cleanup:** `functions/process-stories/src/classify.ts` still contains the earlier chat-JSON classification path and its tests; the deployed worker is Jev-only and esbuild tree-shakes the unused path out of the bundle. Decide whether to keep it as a future fallback or remove it.
- **Local News region:** implemented per reader on 2026-12-30. Settings offers device location (browser geolocation + BigDataCloud reverse geocode) with city search/autocomplete (Open-Meteo, India only) and All India default; stored in `preferences.localRegion` / `localRegionLabel`. Settings shows the picker; `ingest-feeds` creates a region-tagged Google News source on demand for any selected city; `stories.region` is copied from the source; For You filters Local News by the reader's region; classifier prompt updated to "the source's region". Seeded All India + 8 metro city feeds remain. Latest deployments: `ingest-feeds` `6b34103eab12494db910`, `process-stories` `6b347d47f31d40f6cc6d`; `PROCESS_BATCH_SIZE` raised to 80 (config validation now allows up to 200; a manual batch-80 run processed 80 stories in 121s). Verified on-demand Jaipur source + region-tagged stories. City feed queries use `<city> (local OR city OR civic OR police OR municipal) news when:2d` with a per-source `itemLimit` of 20 (added `sources.itemLimit`); the earlier `<city> local news` query returned stale Kolkata items. City sourcing is generic: every reader-selected region gets four Google News source profiles created on demand (main, `-civic`, `-police`, `-city`; itemLimit 20/12/12/12), and existing Kolkata variant rows follow the same naming (verified generic variant creation on Jaipur). `ArticleExtractor` retries 401/403 article fetches once with a browser-compatible user agent; Kolkata ready City stories went from 4 to 14 after re-running 56 Kolkata stories (remaining failures are mostly TOI/403 blocks).
- **Near-duplicate stories:** URL-based dedupe is in place; cross-source near-duplicates (for example the same Cameroon concert-crush story from two outlets) are not clustered (non-goal in v1, backlog candidate).

### Later milestones

- **CI/deployment automation:** repo now lives on GitHub, but there is no CI workflow. Appwrite Function deployment is currently manual (MCP/Console, inline base64) and would benefit from a documented repeatable script or Appwrite CLI flow.

### Quick reference

- Commands: `npm test` (87 tests), `npm run typecheck`, `npm run lint`, `npm run format`, `npm run build`, `npm run check:env`, `npm run appwrite:setup`, `npm run seed:taxonomy`, `npm run seed:sources`, `npm run seed:stories`, `npm run ingest:feeds`, `npm run reprocess:stories -- --ids=<ids>`, `npm run resolve:google [-- --dry-run]`.
- Manual Function test override: `?storyIds=<id1>,<id2>`; optional `?model=<summary-slug>` and `?classifyModel=<jev-slug>`.
- Current model defaults: `LLM_MODEL=google/gemini-2.5-flash-lite`, `LLM_CLASSIFY_MODEL=typesafe/jev-1.16`.
- Runtime setting on Appwrite Sites: `CLIENT_IP_HEADER=x-appwrite-client-ip` (set on the Site). Locally defaults to rightmost `X-Forwarded-For`.
- Never commit `.env.local` or secrets; `LLM_API_KEY` lives only in the `process-stories` Function environment. See `README.md`, `PLAN.md`, and `DESIGN_SYSTEM.md` for the full contracts.
