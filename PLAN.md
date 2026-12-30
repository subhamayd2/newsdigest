# News Digest — Phase 1 Plan (Revision 9)

**Status:** Active implementation — M0–M6, M8, and M9 complete; Appwrite Site deployed at https://newsdigest-6b336856.appwrite.network; remaining M7 hardening items next (see [HANDOFF.md](./HANDOFF.md))
**Date:** 2026-12-29

**Revision 5 changes:** finalized the 15-topic list (Local News replaces Auto & Mobility) and switched ingestion to free sources — Google News RSS, Reddit RSS, and direct publisher RSS/Atom — with per-kind source adapters. OpenRouter remains the v1 LLM provider.

**Revision 6 changes:** dropped Reddit after its unauthenticated RSS endpoints returned 404/429 from both local and Appwrite Cloud networks. The source mix is now Google News RSS, Hacker News via the Algolia `search_by_date` API, and direct publisher/community RSS/Atom feeds, with optional per-source freshness overrides (`maxAgeHours`).

**Revision 7 changes:** implemented M4 and selected `google/gemini-2.5-flash-lite` from a six-model evaluation (recorded in README). Appwrite's current plan enforces a 60-minute minimum schedule interval, so the deployed worker runs hourly with a 40-story batch, concurrency 3, and a 150-second run budget inside the 300-second Function timeout.

**Revision 8 changes:** split the M4 chain: classification now uses `typesafe/jev-1.16` through OpenRouter's Decisions API, while summaries use `google/gemini-2.5-flash-lite`. Jev validation published 19/19 stories; classification costs about $0.00007/story, keeping the full chain near $0.00030/story.

**Revision 9 changes:** recorded the current deployed state (both Functions hourly, 43 passing tests, 809 stories at the 17:23 UTC snapshot), updated milestone and testing status, and documented the unresolved Google News link issue plus M5–M7 follow-ups in the new `HANDOFF.md`.

**Revision 10 changes:** added milestones/status updates for the post-M5 work (feed UX fixes, per-reader Local News region with device location/city autocomplete and on-demand multi-profile city sources, Jev classification confidence, batch size 80) and added **M8 — Scale & caching** covering request-path caching, rate limiting, prefetch reduction, CDN-cached Top Stories, and optimized For You queries/indexing.

**Revision 11 changes:** designed **M9 — User-defined interests**: free-form custom interests stored separately from onboarding's 1–5 curated topic limit, canonicalized shared interest catalog, on-demand Google News sources, third feed stream with deduplicated cursor merge, moderation/caps, and acceptance criteria.

**Revision 12 changes:** implemented and deployed **M9** — shared `interests` table, `createOrGetInterest` and preference validation, on-demand interest sources in `ingest-feeds`, three-stream For You merge, onboarding/Settings custom-interest editor, story-chip labels, live verification, and M9 tests.

**Revision 13 changes:** removed the per-user custom-interest cap. The 5-topic limit is only the curated onboarding rule; custom interests have no per-user limit (global active-interest cap 50 and creation rate limits still bound cost).

**Revision 14 changes:** deployed the Next.js app to Appwrite Sites (`newsdigest`) at https://newsdigest-6b336856.appwrite.network; switched server reads/auth handlers to Appwrite Sites ephemeral request keys, set `CLIENT_IP_HEADER=x-appwrite-client-ip`, and completed production smoke tests.

## 1. Product summary

A mobile-first news digest where each story is a full-screen card and the reader moves through the feed with a vertical, snap-to-card scroll (Instagram Reels-style). After sign-up, an onboarding flow lets users pick **up to 5 topics from a curated set of 15** (chosen by us), with optional subtopic narrowing; they can change these selections later in Settings. M9 extends this with **user-defined custom interests** (free-form labels, up to 5 per reader) that are stored separately and do **not** count toward the onboarding 1–5 curated-topic limit. A scheduled pipeline ingests curated news feeds plus on-demand custom-interest feeds, then an **LLM chain** extracts each article, assigns it to a topic/subtopic, and writes a bite-sized summary (a short TLDR plus a few key points) so one story fits on one screen.

**Goals**
- One story per screen, minimal chrome, smooth scrolling on phones.
- An onboarding flow that captures up to 5 of 15 curated topics, and a feed filtered to those topics/subtopics, with a general "Top Stories" view always available.
- Fresh, deduplicated stories with consistent, short, accurate summaries.
- Save stories across sessions; share any story as a link.
- Fast first load and resilience when feeds, article pages, or the LLM fail.

**Non-goals for v1** — user-created topics, likes/comments, push notifications, email newsletters, search, full in-app article reading, native apps, multi-language, ranking beyond explicit selections, near-duplicate story clustering, admin UI for taxonomy.

## 2. Decisions to confirm

Recommended defaults are used throughout this plan unless changed. None of them change the overall architecture; they change scope and configuration.

| # | Decision | Recommended default | Alternative |
|---|---|---|---|
| D1 | Access + personalization | Public "Top Stories" feed; sign-in to choose topics and get a "For You" feed | Whole app behind sign-in |
| D2 | Taxonomy | 15 admin-curated top-level topics (chosen by us; list in §6), each with subtopics, seeded into the DB | Different topic list, flat categories, user-created topics |
| D3 | Selection rules | Onboarding selects 1–5 topics from the 15; Settings can follow more (up to the full active catalog). A selected topic includes all its subtopics by default, with optional narrowing to specific subtopics; the onboarding 5-topic cap counts distinct parent topics | Subtopic-only selection, unlimited onboarding topics |
| D4 | Summary source material | Fetch the public article page and extract main text; fall back to the RSS excerpt when it is at least 300 characters; never store full text | RSS content only |
| D5 | Summary format | TLDR (≤ 240 chars) + 2–3 key-point bullets (≤ 120 chars each) | Single paragraph only |
| D6 | LLM provider + model | OpenRouter for v1: `typesafe/jev-1.16` (Decisions API) for classification and `google/gemini-2.5-flash-lite` (Chat Completions) for summaries; both are configurable through `LLM_CLASSIFY_MODEL` and `LLM_MODEL` | A different provider now, or a fixed model slug before evaluation |
| D7 | Chain implementation | Explicit stage modules calling OpenRouter's Decisions API (Jev) and Chat Completions API (Gemini) + Zod validation; LangChain.js optional | LangChain.js required |
| D8 | Onboarding | Required after first sign-up: choose 1–5 of the 15 topics, optional subtopic narrowing; editable later in `/settings`; no skip by default | Skippable onboarding, exactly 5 topics required |
| D9 | Interactions in v1 | Bookmark + share only | Likes/comments |
| D10 | Hosting | Appwrite Sites for Next.js and Appwrite Cloud for backend (current decision); Vercel as an alternative | Vercel for Next.js + Appwrite Cloud |
| D11 | Feed ordering | Newest first within the user's selected topics | Curated/personalized ranking |
| D12 | News sources (v1) | Free sources only: Google News RSS (topic/query feeds), Hacker News Algolia, and direct publisher/community RSS/Atom; no paid news APIs or source API keys | Paid news API, other free feeds |

**Remaining inputs:** the target city/region for Local News (the default seed uses an India-level local mix until specified). The OpenRouter key and M4 models are configured in the `process-stories` Function: `google/gemini-2.5-flash-lite` for summaries and `typesafe/jev-1.16` for classification. The 15-topic list and free-source strategy are set; swap anything later via the seed scripts.

## 3. MVP scope

**In scope**
- Email/password auth: sign up, sign in, sign out, password reset (requires email configured in Appwrite), protected routes.
- A curated taxonomy of 15 topics with subtopics, stored in the DB.
- Required post-signup onboarding: choose 1–5 topics of the 15, with optional subtopic narrowing.
- Settings screen to change topics/subtopics later.
- Stored preferences and a personalized feed ("For You") plus a general "Top Stories" view.
- Feed ingestion Function over free sources (no paid news API or source keys): Google News RSS, Hacker News Algolia, and direct publisher/community RSS/Atom, with source-specific adapters, link resolution, normalization, URL deduplication, and creation of pending story candidates.
- Processing Function: article extraction, LLM classification, LLM bite-sized summarization, validation/repair, retries, status transitions, safe fallbacks.
- Reels-style feed: SSR first page, preference-aware cursor pagination, full-screen snap cards with TLDR + bullets, loading/empty/error/end states, keyboard navigation on desktop.
- Bookmark toggle (optimistic, sign-in prompt when signed out), saved page.
- Share via Web Share API with clipboard fallback; `/story/[id]` with Open Graph metadata.
- Responsive mobile-first layout, accessibility/performance passes, tests, deployment.

**Out of scope for v1 (candidate backlog)**
Personalized ranking, user-created topics, admin UI for taxonomy (manage via seed script/console), near-duplicate clustering across sources, likes/comments, OAuth, anonymous cookie-based topic selection, notifications/email digest, search, image mirroring to Appwrite Storage, pull-to-refresh, PWA/offline, analytics, paid news APIs.

## 4. Core user flows

1. **Browse (visitor)** — opens `/`, sees Top Stories in the reels feed; can scroll/page through all current stories; can sign in or sign up.
2. **Onboarding** — signs up → is routed to `/onboarding` (signed-in users who haven't completed onboarding are redirected there) → sees the 15 topics → picks 1–5, optionally expanding a topic to narrow its subtopics → continues → `/` opens in For You mode showing matching stories. Continue is disabled until at least 1 topic is selected; there is no skip by default.
3. **Edit topics in Settings** — from the feed header/account menu → `/settings` → changes topics or subtopic narrowing (any number of topics, at least 1) → saves → feed reloads with the new For You selection. Top Stories remains reachable via `/?view=top`.
4. **Browse (personalized)** — scrolls snap cards with TLDR + key points; can switch between For You and Top Stories; the next page loads before the end of the current set.
5. **Save while signed out** — taps bookmark → sign-in/sign-up prompt → authenticates → returns to the feed and bookmarks.
6. **Save and revisit** — signed-in user bookmarks a card (optimistic fill + toast) → `/saved` lists saved stories newest-first → unbookmarking removes them.
7. **Share** — share sheet (mobile) / copy link (desktop) → recipient opens `/story/[id]` with title, summary, and image preview.
8. **Fresh content** — `ingest-feeds` enqueues candidates → `process-stories` runs the LLM chain → ready stories appear at the top of matching feeds on the next load.

## 5. Architecture

```mermaid
flowchart LR
  B[Browser: Next.js UI] -->|Auth SDK| A[Appwrite Auth]
  B -->|feed, saves, preferences| N[Next.js server: SSR, Route Handlers, Server Actions]
  N -->|read-only key or user session| D[(Appwrite Databases)]
  A -->|session cookie| B
  IF[Scheduled Function: ingest-feeds] -->|Google News, Hacker News, publisher RSS| RSS[Free feeds]
  IF -->|pending candidates| D
  PF[Scheduled Function: process-stories] -->|claim pending| D
  PF -->|fetch article page| WEB[Publisher pages]
  PF -->|classify + summarize| LLM[OpenRouter]
  PF -->|ready stories| D
```

**Components**
- **Next.js (App Router, TypeScript)** — UI, SSR of the personalized first feed page, `/api/feed` route handler, Server Actions for topics and bookmarks, auth pages, story and saved pages.
- **Appwrite Auth** — email/password accounts and sessions using Appwrite's Next.js SSR session-cookie pattern (browser SDK creates/removes the session; server helpers create a session-bound client from the cookie and validate with `account.get()`).
- **Appwrite Databases** — `topics`, `subtopics`, `sources`, `stories`, `preferences`, `bookmarks`.
- **Appwrite Function `ingest-feeds`** (cron) — turns configured feeds into pending story candidates. No LLM calls.
- **Appwrite Function `process-stories`** (cron worker) — claims pending candidates, runs the LLM chain via OpenRouter, and publishes ready stories. The only place the OpenRouter key exists.
- **Optional cleanup Function** — retention for stories/candidates and orphan bookmarks.

**Why split ingestion and processing:** feed fetching is fast and cheap; the LLM chain is slow, expensive, rate-limited, and failure-prone. Decoupling bounds each Function's runtime, allows retries without refetching feeds, controls concurrency and LLM spend, and keeps failed content out of the feed.

**Data access rules**
- The browser never calls Appwrite Databases directly for application data. All reads/writes go through the Next.js server.
- Public reads (`/` initial page in Top mode, `/api/feed` in Top mode, `/story/[id]`) use a server-only API key with `databases.read`; taxonomy reads also run server-side.
- User operations (preferences, `/saved`, bookmarks) use a session-bound Appwrite client; Appwrite permissions are the source of truth. The server derives the user from the session and never trusts a client-supplied user ID.
- Personalized feed responses are computed server-side from stored preferences and sent `Cache-Control: private, no-store`; Top Stories responses can use a short public cache TTL. Never cache a personalized response publicly.
- The OpenRouter API key lives only in the `process-stories` Function environment. The Next.js app never calls OpenRouter or any LLM.
- The admin/provisioning key is used only by local setup/seed scripts and is never deployed or exposed client-side.

## 6. Taxonomy and personalization

**Curated topic set (15 topics)** — chosen by us as the starter taxonomy and seeded into the DB (editable in the seed script/console; swap topics if desired):

| Topic | Subtopics |
|---|---|
| Local News | City, Region, Civic, Community |
| India | Politics, Economy, States, Society, Judiciary |
| World | Geopolitics, Conflicts, Diplomacy, Global Economy |
| Business | Markets, Companies, Finance, Economy |
| Personal Finance | Investing, Tax, Retirement, Insurance |
| Technology | Cybersecurity, Consumer Tech, Software & Platforms, Enterprise Tech |
| AI | Models & Research, Products, Policy & Safety, Industry Adoption |
| Startups | Funding, Founders, Products, Policy |
| Science | Space, Physics, Biotech, Research |
| Health | Public Health, Medicine, Wellness, Health Policy |
| Climate & Environment | Climate, Energy, Nature, Pollution |
| Sports | Cricket, Football, Tennis, Other Sports |
| Entertainment | Movies, Streaming, Music, Gaming |
| Education | Schools, Higher Education, Exams, Skills |
| Lifestyle | Food, Travel, Style, Relationships |

This gives 15 top-level topics and 61 subtopics (5 under India, 4 under each other topic) — comfortably under Appwrite's IN-list limit. Some topics intentionally overlap (AI vs. Technology, Startups vs. Business/Technology); the classification prompt carries precedence rules ("classify by primary subject; prefer AI/Startups when that is the core subject") plus topic descriptions/keywords. Each topic and subtopic gets `name`, `slug`, a short `description`, and (for subtopics) classifier `keywords`. Taxonomy is admin-curated; there is no user-facing topic creation in v1.

**Local News** is per reader: Settings stores `localRegion` / `localRegionLabel` (device location or city autocomplete; All India default). Sources and stories carry a `region` slug; `ingest-feeds` creates a region-scoped Google News source on demand for cities readers select; the For You feed shows Local News stories matching the reader's region. Sources mapped to Local News carry a Local News default subtopic as the classifier prior.

**Selection semantics**
- Onboarding and Settings present the 15 top-level topics. Onboarding requires **1–5 topics**; later in Settings the reader can follow **any number of topics** (at least 1). A selected topic includes all its subtopics by default (including subtopics added later).
- A selected topic can optionally be narrowed: expanding it lets the user keep "All subtopics" (stored as `topicId`) or choose specific subtopics (stored as individual `subtopicIds` for that topic, with the parent `topicId` removed).
- The onboarding 5-topic cap counts distinct parent topics — whether stored as a whole `topicId` or as narrowed subtopics. During onboarding the UI blocks a sixth selection and the server rejects payloads exceeding 5 distinct topics; once onboarding is complete, Settings allows up to the full active catalog.
- Preferences store `topicIds` (whole-topic follows) and `subtopicIds` (narrowed follows). At query time the server expands each followed `topicId` into its active subtopics, unions with explicit `subtopicIds`, dedupes, and filters stories by `subtopicId IN (...)`.
- At least one topic is required to finish onboarding and to save Settings; empty selections are not allowed. The general feed is always available as Top Stories (`/?view=top`), not by clearing interests.
- Selection validation is server-side: only active topic/subtopic IDs are accepted, duplicates are removed, at least 1 distinct parent topic is required, and the 1–5 cap is enforced for onboarding while Settings can select up to all active topics. Keep the active taxonomy under Appwrite's `Query.equal` IN-list limit; chunk the query if it ever grows beyond it.
- Privacy: preferences are per user and read only for that session; personalized feed responses are never cached publicly.

**Personalization access:** personalization is for signed-in users. Anonymous visitors get Top Stories; signing up is required to onboard. A signed-in user without completed onboarding (no preferences document or `onboardingCompletedAt` unset) is redirected to `/onboarding` from the feed and settings. Anonymous cookie-based selection is backlog.

**Onboarding flow (`/onboarding`)**
- Shown after sign-up and to any signed-in user who has not completed onboarding. One mobile-first screen: heading ("Choose up to 5 topics"), live counter ("2 of 5 selected"), and the 15 topics as selectable cards.
- Tapping a topic card selects/deselects the whole topic. Each card can expand to show its subtopics; "All subtopics" is the default, and users can deselect individual subtopics to narrow. Narrowing does not consume an extra topic slot.
- A sixth topic cannot be selected while 5 are active (disabled card + helper text). Continue is disabled until at least 1 topic is selected. No skip by default.
- Continue runs a Server Action that validates and saves preferences (active IDs, 1–5 distinct parent topics), sets `onboardingCompletedAt`, revalidates `/`, and redirects to `/` in For You mode.

**Settings (`/settings`)**
- Reachable from the account menu and the feed header. Contains the same topic picker with current selections applied, plus account details and sign-out.
- Saving changes enforces at least 1 topic and allows any number up to the full active catalog, updates preferences, revalidates `/`, and returns to the feed so the new For You selection is visible immediately.
- The 15-topic set is always shown, even when fewer than 5 are selected.

**After saving**, the feed reloads in For You mode. A signed-in user who opens `/?view=top` is in Top Stories mode; a control in the feed header switches back and forth and is reflected in the URL. Because a signed-in user always has at least one selected topic, there is no "Top Stories because nothing is selected" state.

## 7. Data model

Appwrite Databases, database `news_digest` (IDs via env). Note for newer Appwrite releases: if the project uses the TablesDB API, map collection → table, document → row, attribute → column; the schema is unchanged. Use the SDK version matching the project.

### `topics`

| Attribute | Type | Req | Notes |
|---|---|---|---|
| name | string(80) | yes | Display name |
| slug | string(80) | yes | Stable identifier used by the classifier and prompts |
| description | string(500) | no | Shown in the picker; also a classifier hint |
| color | string(20) | no | Hex color for chips/fallback gradient |
| sortOrder | integer | yes | Picker ordering |
| active | boolean | yes | Inactive topics are hidden and not accepted |

- **Indexes:** unique `slug`; key `active` + `sortOrder`.
- **Permissions:** read by any; writes admin only (seed script/console).

### `subtopics`

| Attribute | Type | Req | Notes |
|---|---|---|---|
| name | string(80) | yes | e.g., "AI" |
| slug | string(80) | yes | Unique; classifier output target |
| topicId | string(36) | yes | Parent topic |
| description | string(500) | no | Classifier hint |
| keywords | string[] | no | Extra classifier hints |
| sortOrder | integer | yes | |
| active | boolean | yes | |

- **Indexes:** unique `slug`; key `topicId` + `sortOrder`; key `active`.
- **Permissions:** read by any; writes admin only.

### `interests` (M9 user-defined custom interests)

Shared canonical catalog of free-form reader interests (for example `formula-1`, `kolkata-metro`, `ai-policy`). Populated as readers add interests; validated and rate-limited by the `createOrGetInterest` Server Action.

| Attribute | Type | Req | Notes |
|---|---|---|---|
| slug | string(60) | yes | Unique canonical slug from normalized label |
| label | string(80) | yes | Display label, trimmed reader-provided text |
| query | string(200) | no | Optional admin override for the Google News search query; defaults to `<label> when:2d` |
| sourceId | string(36) | no | Shared Google News source created on demand by `ingest-feeds` |
| status | string(20) | yes | `active` or `disabled` (admin moderation); disabled interests are hidden and rejected |
| createdBy | string(36) | no | Appwrite user ID who first created the interest |
| createdAt | datetime | yes | |
| updatedAt | datetime | yes | |

- **Indexes:** unique `slug`; key `status` + `createdAt`.
- **Permissions:** public read; authenticated create via the validated Server Action (`user-create` with public read, no client update/delete); admin/Function keys can disable or update `sourceId`. No client-side DB calls.

### `sources` (ingestion configuration)

| Attribute | Type | Req | Notes |
|---|---|---|---|
| name | string(120) | yes | Publisher name shown on cards |
| feedUrl | string(2048) | yes | Unique index |
| kind | string(20) | yes | `rss` (direct publisher/other), `google_news`, or `hn_algolia` — selects the ingestion adapter |
| siteUrl | string(2048) | yes | |
| defaultSubtopicId | string(36) | yes | Classifier prior + fallback when classification fails |
| region | string(40) | no | Local News region slug for region-scoped local sources |
| interestSlug | string(60) | no | Custom-interest slug for M9 on-demand interest sources |
| itemLimit | integer | no | Optional per-source candidates-per-run override |
| logoUrl | string(2048) | no | |
| active | boolean | yes | |
| lastFetchedAt | datetime | no | |
| lastError | string(500) | no | |
| maxAgeHours | integer | no | Optional per-source freshness override in hours; defaults to `MAX_AGE_HOURS` |

- **Permissions:** function/server only. Adding/changing a source requires no redeploy.

### `stories` (candidate + published digest)

| Attribute | Type | Req | Notes |
|---|---|---|---|
| url | string(2048) | yes | Original article URL |
| urlHash | string(64) | yes | SHA-256 of canonical URL |
| sourceId | string(36) | yes | |
| sourceName | string(120) | yes | Denormalized for cards |
| region | string(40) | no | Local News region slug copied from the source; defaults to `india` for local-news classifications |
| interestSlug | string(60) | no | Custom-interest slug copied from an M9 interest source |
| title | string(300) | yes | Cleaned source headline (no rewriting) |
| rawExcerpt | string(1000) | no | Feed-provided excerpt; retry/fallback material |
| imageUrl | string(2048) | no | From feed, or extracted `og:image` by the worker |
| publishedAt | datetime | yes | Feed publish date; fallback ingest time |
| ingestedAt | datetime | yes | |
| status | string(20) | yes | `pending`, `processing`, `ready`, `failed` |
| attempts | integer | yes | Default 0 |
| nextAttemptAt | datetime | no | Retry/queue time |
| processingStartedAt | datetime | no | Lock timestamp for stale-lock reclaim |
| lastError | string(500) | no | Classified error reason (no secret/PII) |
| summary | string(300) | no | Required when ready; TLDR ≤ 240 chars |
| keyPoints | string[] | no | Required when ready; 2–3 bullets, each ≤ 120 chars |
| topicId | string(36) | no | Required when ready |
| subtopicId | string(36) | no | Required when ready |
| summarySource | string(20) | no | `llm` (optionally `excerpt` if a fallback mode is added) |
| classificationSource | string(20) | no | `llm` or `source_default` |
| classificationConfidence | double | no | Jev classification confidence (0–1) |
| llmModel | string(80) | no | Model used |
| promptVersion | string(20) | no | Chain/prompt version for reprocessing |
| contentHash | string(64) | no | Hash of extracted content used |
| processedAt | datetime | no | |
| llmInputTokens | integer | no | Cost tracking |
| llmOutputTokens | integer | no | Cost tracking |

- Appwrite can't express conditional requirements, so the worker enforces: before setting `status=ready`, `summary`, `keyPoints`, `topicId`, and `subtopicId` must all be present and valid.
- **Indexes:** unique `urlHash`; key `status` + `publishedAt` (Top Stories); key `status` + `subtopicId` + `publishedAt` (For You curated stream); key `status` + `subtopicId` + `region` + `publishedAt` (For You regional Local News stream); key `status` + `sourceId` + `publishedAt` (M9 For You custom-interest stream); key `status` + `nextAttemptAt` (worker queue).
- **Permissions:** read by any (feeds are public content); no client write; writes via the Functions' dynamic keys only.
- **Retention:** ready stories 30 days; failed candidates 7 days; optional cleanup Function deletes them and orphan bookmarks. Bookmark joins filter out missing stories.

### `preferences`

Document ID = the user's Appwrite Auth user ID (one preferences row per user).

| Attribute | Type | Req | Notes |
|---|---|---|---|
| topicIds | string[] | no | Whole-topic follows |
| subtopicIds | string[] | no | Specific subtopic follows |
| localRegion | string(40) | no | Local News region slug (`india` default or city-state slug) |
| localRegionLabel | string(120) | no | Display name for the selected region |
| customInterestSlugs | string[] | no | M9 custom-interest slugs; validated against active `interests`, deduped, no per-user cap, separate from curated topics |
| onboardingCompletedAt | datetime | no | Set when onboarding is completed |
| updatedAt | datetime | yes | |

- **Permissions:** document-level owner-only (`Role.user(userId)`); created/updated only by the server after session validation, using the document ID equal to the session user ID.
- No custom indexes needed (fetched by document ID). `topicIds` and `subtopicIds` are validated against the active taxonomy on every write; `customInterestSlugs` against active interests.
- **Invariant:** once onboarding is completed, a preferences document has at least 1 and at most 5 distinct curated parent topics selected — counted as `topicIds` plus the parents of `subtopicIds`. **Custom interests are not counted toward this 1–5 limit and have no per-user cap**; the global active-interest cap (50) bounds catalog/source growth. Enforced by the Server Action.

### `bookmarks`

| Attribute | Type | Req | Notes |
|---|---|---|---|
| userId | string(36) | yes | From validated session |
| storyId | string(36) | yes | Story must exist and be ready at creation time |
| createdAt | datetime | yes | |

- **Indexes:** unique compound `userId` + `storyId`; key `userId` + `createdAt`.
- **Permissions:** document-level owner-only (`Role.user(userId)`), created server-side after session validation.

**Deferred:** `profiles`, `reading_history`, notification data. Full article text is never stored in the database; only the short LLM output, metadata, and the hash of the extracted text.

## 8. Content pipeline and LLM chain

### 8.1 `ingest-feeds` (scheduled)

**Trigger:** cron every 15–30 minutes (start at 30, tune). Manual execution from the Appwrite console for testing. Confirm cron granularity/syntax for the installed Appwrite version.

**Steps**
1. Load active sources and dispatch by `kind` (`rss`, `google_news`, `hn_algolia`); iterate with per-source isolation (one failing feed logs and continues). Use a timeout, a descriptive user agent, and respect each provider's rate limits/usage rules.
2. Fetch and parse the feed (RSS/Atom, including YouTube channel Atom feeds with `media:description` kept as the excerpt); cap items per feed; skip items older than 48 hours or missing a title/URL. YouTube entries are summarized from title + description (watch page metadata with feed fallback). Followed curated topics also produce on-demand `youtube-<topicId>` Google News sources (`site:youtube.com <topic> when:2d`) automatically.
3. For `google_news`, resolve the Google link to the publisher URL (follow redirects; when Google serves its HTML interstitial, decode the `data-n-a-*` signals via Google's batchexecute endpoint) and take the publisher name from the feed's `<source>` element; skip candidates whose link cannot be resolved instead of queueing unprocessable Google links. For `hn_algolia`, parse the JSON `hits` list from the Algolia `search_by_date` API, queue only link posts with an external URL, skip self/text posts, and derive the publisher name from the URL. For `rss`, use the entry link and feed metadata.
4. Normalize: decode entities, strip HTML, canonicalize URL (remove `utm_*`/`fbclid`, fragments, trailing slash; lowercase host), compute SHA-256, trim `rawExcerpt`, pull the image from enclosure / `media:content` / `media:thumbnail` / first `<img>`.
5. Deduplicate against existing `urlHash` values (indexed lookup) and within the current batch, using the resolved article URL when available.
6. Insert candidate documents with `status=pending`, `attempts=0`, `nextAttemptAt=now`, `sourceId`, `sourceName`, `title`, `rawExcerpt`, `imageUrl` (if any), `publishedAt`, `ingestedAt`. No LLM call.
7. Log `{source, kind, fetched, inserted, skipped, errors}`; update `lastFetchedAt` / `lastError`.

**Guarantees:** re-running is safe (unique `urlHash` + pre-check); one bad feed never blocks the rest; only candidates are queued, so the LLM only sees genuinely new stories.

**Free-source strategy (v1):** no paid news APIs or source API keys.
- **Google News RSS** — topic feeds and query feeds (per topic/subtopic and the configured locality); broad free coverage. Locale is baked into the seeded feed URLs (default `en-IN`/`IN`, configurable in the seed script).
- **Hacker News Algolia** — `search_by_date` queries for high-score link posts. The M3 seed keeps the supplied React query and adds a general top-stories query; self/text posts without an external URL are skipped, and the publisher name is derived from the linked URL.
- **Direct publisher RSS/Atom** — free publisher feeds (e.g., BBC, The Guardian, The Hindu, Indian Express, NDTV, LiveMint) mapped to topics/subtopics; preferred where aggregator resolution or extraction is unreliable. Adding one is a `sources` row with `kind=rss`; any other free RSS feed (e.g., Hacker News) fits the same adapter.
- **Seed mix (M3):** 15 Google News feeds covering all 15 topics (search queries for narrower topics and Local News), 2 Hacker News Algolia queries, and 30 direct RSS feeds across general news sections and tech/community sites (BBC, The Guardian, NPR, The Hindu, Mint, TechCrunch, The Verge, Ars Technica, MIT Technology Review, HackerRank, Medium, DEV, Product Hunt, and others). Every source gets `kind` and `defaultSubtopicId`; low-frequency sources can set `maxAgeHours`. Cap items per source per run and isolate failures. Check each provider's terms for this use and keep publisher attribution + outbound links.
- **Custom-interest sources (M9, implemented):** `ingest-feeds` reads active `interests`, creates/reuses one shared Google News source per interest (`id` `interest-<slug>`, `interestSlug`, `query = label + " when:2d"`, `itemLimit=8`, `defaultSubtopicId=world-geopolitics` as neutral classifier fallback, `region` null), and copies `interestSlug` onto inserted stories. Sources for disabled or unfollowed interests are deactivated/skipped. Global active-custom-interest cap (initial 50) bounds ingest runtime and queue growth; log custom-source creation/ingest counts.

### 8.2 `process-stories` (scheduled worker)

**Trigger:** hourly in the deployed v1 (`interval: 60` is the minimum Appwrite's current plan allows), with batch size 80 (raised from 40 on 2026-12-30), concurrency 3, and a 150-second run budget so in-flight work finishes inside the 300-second Function timeout. Manual execution for testing and backlog runs.

**Queue handling**
1. At the start of a run, reclaim `processing` stories whose `processingStartedAt` is older than the stale threshold (e.g., 10 minutes) by resetting them to `pending` (this run can pick them up again).
2. Query up to N candidates (deployed default 40) with `status=pending` and `nextAttemptAt <= now`, oldest queue time first.
3. Claim each by setting `status=processing`, `processingStartedAt=now`, `attempts = attempts + 1`; skip anything already claimed. Process with bounded concurrency (2–3) and stay within the Function timeout.
4. Any work not finished in this run remains `pending` for the next run.

**Per-story LLM chain**

1. **Extract (deterministic).** Fetch the article URL with a timeout and a descriptive user agent; honor robots.txt and rate limits; parse HTML and extract the main text with Readability. Fall back to `rawExcerpt` if the page is unavailable, blocked (401/403/paywall), or yields too little text. Compute `contentHash`. If the usable text is too thin (e.g., < ~300 chars after extraction and the feed excerpt is also too thin), mark a permanent failure (`insufficient_content`) — never ask the LLM to invent a summary from a headline alone.
2. **Classify (Jev decision).** Input: title, first ~2k chars of content (or excerpt), source name, source default subtopic, and the active taxonomy (as `choice` criteria). Jev returns a typed subtopic choice with confidence. Validate that the ID exists and map it to its parent topic. If the answer is refused, invalid, or below a configurable confidence threshold, use `sources.defaultSubtopicId` and set `classificationSource=source_default`; the summary still proceeds.
3. **Summarize (LLM call 2).** Input: title, source name, topic/subtopic names, and extracted content (truncated to a token budget, e.g., ~6–8k tokens, with clear delimiters). Output JSON: `{summary, keyPoints}`. Prompt constraints: neutral tone, plain language, only facts present in the source, attribute contested claims to the source, no opinions or speculation, numbers/names only if in the source, don't repeat the headline, TLDR in 1–2 sentences (≤ 240 chars), 2–3 key-point bullets (≤ 120 chars each). Low temperature.
4. **Validate / repair (deterministic + optional third call).** Validate with Zod: summary length, bullet count and lengths, no empty/duplicate bullets, valid topic/subtopic. If invalid, make one repair call that includes the validation errors; if still invalid, mark a permanent failure. Optionally enable a grounding check (flag-gated LLM judge or entity-overlap heuristic) that flags bullets not supported by the source; the default is deterministic validation + source-grounded prompt to control cost.
5. **Publish.** Update the story with `summary`, `keyPoints`, `topicId`, `subtopicId`, `imageUrl` (from feed or extracted `og:image`), `summarySource=llm`, `llmModel`, `promptVersion`, `contentHash`, `processedAt`, token counts, `status=ready`, and clear locks/errors.

**Failure and retry rules**
- **Transient** (OpenRouter 429/5xx/timeout, network errors, temporary DB errors): return to `status=pending`, set `nextAttemptAt = now + backoff` (e.g., 1, 5, 15, 60 minutes), keep the attempt count. After a max attempts cap (e.g., 5) mark `failed`.
- **Permanent** (insufficient content, invalid output after repair, invalid taxonomy after source fallback, 4xx article fetch with no usable excerpt): mark `failed` with a classified `lastError`; never publish and do not retry indefinitely.
- **OpenRouter config/account errors** (401/403 invalid key, 402 insufficient credits, 404 unknown model slug): stop processing further LLM calls for this run, log/alert, leave stories `pending`, and do not consume per-story attempts; this is an operations/config problem, not a story failure.
- Classification failure alone never blocks publication: fall back to the source's default subtopic. Summary failure means the story is not published.
- **No excerpt-fallback publishing in v1** (keeps quality consistent). A flag-gated fallback that publishes the trimmed excerpt if the LLM is unavailable can be added later; the schema already has `summarySource`.

**Cost, safety, and observability**
- Cap items per run, concurrency, attempts, input tokens, and output tokens; deduplicate before any LLM call. Log per-story `{urlHash, stage, duration, attempts, errorClass, inputTokens, outputTokens, model}`; store token counts from OpenRouter's `usage` field on the story. Consider a daily token/cost budget gate if spend becomes a concern.
- Treat article content as untrusted data: delimit it, instruct the model to ignore instructions found inside it, expose no tools to the model, and only accept the validated JSON schema. Do not let the model trigger network requests or follow links.
- Prompts live as versioned constants in the Function code; store `promptVersion` and `llmModel` on each story. Provide a local admin script (`reprocess-stories.ts`) to reset selected ready stories to `pending` after prompt/model changes (within the retention window).
- Never store the extracted article body; it lives only in Function memory. Store `contentHash` and the short output.
- Article fetching: public URLs only, no paywall/auth bypass, respect robots/terms, rate-limit per domain. If a source's terms don't allow page fetching, rely on its feed content instead.

**Event-triggered processing** (Function trigger on story creation) is a future low-latency option; the scheduled worker is chosen for predictable concurrency and rate-limit control.

### 8.3 OpenRouter configuration (v1 LLM provider)

- **Adapters:** `src/llm/jev.ts` calls OpenRouter's Decisions API (`POST {LLM_BASE_URL}/decisions`, default base `https://openrouter.ai/api/v1`) for the Jev `choice` question; `src/llm/openrouter.ts` calls the OpenAI-compatible Chat Completions API for summaries. Both use `fetch` and share error mapping.
- **Config:** `LLM_API_KEY` (OpenRouter key), `LLM_MODEL` (summary model, `google/gemini-2.5-flash-lite`), `LLM_CLASSIFY_MODEL` (Jev decision model, `typesafe/jev-1.16`), optional `LLM_BASE_URL`, `LLM_TIMEOUT_MS`, `LLM_MAX_OUTPUT_TOKENS`, and app-attribution headers (`HTTP-Referer` / `X-Title`). The classifier must be a Jev decisions model, not `jev-router` or a chat model.
- **Model choice:** do not hardcode a slug. M4 evaluated six chat models as a single chain on three representative stories and selected `google/gemini-2.5-flash-lite` for summaries ($0.10 / $0.40 per 1M tokens; 3/3 valid). Jev 1.16 was then validated as the classifier on 19 stories: 19/19 published, 15 direct choices, 4 source-default fallbacks; Jev is priced at $0.021/M input and $0/M output (~$0.00007/story classification). The full comparison and validation are in README.
- **Structured output:** summaries request a JSON-object response with low temperature and bounded max tokens, are validated with Zod, and get one repair step. Classification uses Jev's typed `choice` answer validated against the taxonomy; low-confidence, refused, or invalid choices fall back to the source default.
- **Error mapping:** 429/5xx/timeouts are transient (retry with backoff); 401/402/403/404-model errors are config/account errors (fail fast for the run, keep stories `pending`, don't burn per-story attempts); malformed content goes through validation/repair. Surface credit exhaustion and auth failures in logs/alerts.
- **Usage and cost:** read `usage.prompt_tokens` / `usage.completion_tokens` (and any cost field OpenRouter returns) from each response and store token counts on the story. Set a per-run call cap based on the evaluation and monitor credits/limits.
- **Data handling and routing:** article text leaves our system for OpenRouter and the upstream model provider(s) it routes to. Configure OpenRouter provider-routing/data-collection settings for the required privacy posture where available, document this in the privacy policy, and send only the truncated text the summary prompt needs. Review OpenRouter's current data-policy options before launch.
- **Outage behavior:** if OpenRouter is unavailable or out of credits, candidates remain `pending` and retry later; the feed keeps serving previously `ready` stories. Optional fallback model slugs are configuration, not required for v1.

### 8.4 Optional cleanup

A daily cleanup Function (or worker step) deletes failed candidates older than 7 days, ready stories older than 30 days, and bookmarks whose stories no longer exist. Optional for v1; bookmark queries always tolerate missing stories.

## 9. Routes and UI

| Route | Access | Purpose |
|---|---|---|
| `/` | Public | Reels feed. Signed-in users with completed onboarding: For You by default; `?view=top` shows Top Stories. Visitors: Top Stories. Signed-in users without completed onboarding are redirected to `/onboarding`. |
| `/onboarding` | Signed in | Required first-run flow: choose 1–5 of the 15 topics, optional subtopic narrowing; no skip |
| `/settings` | Signed in | Change topics/subtopics (no 5-topic cap; any number of topics), account details, sign-out |
| `/story/[id]` | Public | Shareable digest page with TLDR, key points, source, open-original CTA, Open Graph metadata; 404 for unknown/non-ready IDs |
| `/saved` | Signed in | Bookmarked stories, newest saved first |
| `/login`, `/signup`, `/forgot-password` | Public (redirect if signed in) | Auth forms; sign-up success → `/onboarding`; sign-in returns to validated `next` (server guard sends users without completed onboarding to `/onboarding`) |
| `/api/feed?cursor=&limit=&view=` | Public | Cursor-paginated feed. Applies the session user's preferences unless `view=top`; anonymous requests get Top Stories; limit 1–20, default 10. Personalized responses are private/no-store. |

**Page shell**
- Dark, full-height feed. Top overlay: brand left; right: a compact For You / Top switch for signed-in users (with onboarding completed; link/segmented control backed by the URL), Settings shortcut, Saved icon, and account menu. On desktop the feed is a centered column (~420–480 px wide) on a dark canvas with subtle keyboard hints; on mobile it is full-bleed. No bottom nav in v1.
- Signed-in users who have not completed onboarding are redirected to `/onboarding` before the feed renders. Signed-out visitors see Top Stories and Sign in / Sign up in the account menu; signing up leads into onboarding.

**Feed mechanics**
- A dedicated scroll container (`h-dvh`, `overflow-y-auto`, `snap-y snap-mandatory`, `overscroll-behavior: contain`), each card a `h-dvh snap-start snap-always` section. Avoid page-level snap so the overlay header and routing stay simple. Use dynamic viewport units and safe-area insets (`viewport-fit=cover`).
- No internal card scrolling. Clamp the headline (max ~4 lines), TLDR (max ~3 lines), and up to 3 bullets (each max ~2 lines) so every card fits one viewport. Tighten type sizes on short screens. Verify on a 360×640 viewport.
- Initial page is server-rendered with the user's preferences and mode; subsequent pages come from `/api/feed` with the same `view` param and the session cookie. Fetch when ~3 cards remain via `IntersectionObserver`; merge by ID, guard concurrent requests, stop when `nextCursor` is null. Score/scrolling state resets when preferences change (page navigation after save).
- Keyboard: ↑/↓ (and j/k) scroll one card when focus is in the feed and not in an input; respect `prefers-reduced-motion`. Preload only the current card's image; lazy-load the rest; use a gradient fallback for missing images.

**Card anatomy (bottom to top)**
- Background image (`object-cover`) with top/bottom gradient overlays for contrast.
- Right action rail: bookmark (filled when saved) and share icon buttons with accessible labels; ≥44 px touch targets.
- Bottom content: subtopic chip (e.g., "AI"), source name + relative time, headline, TLDR, 2–3 key-point bullets (a semantic list), and "Read full story ↗" (`rel="noopener noreferrer"`). A small "AI summary" disclosure near the source or link area supports trust; the story page can show "AI summary based on <source>" explicitly.
- Relative time is computed client-side (or hydrated carefully) to avoid timezone hydration mismatches; absolute timestamp in `title`.

**States**
- Initial SSR content → loading indicator card between pages → end-of-feed card ("You're all caught up") → error card with Retry → empty state when there are no ready stories.
- Personalized empty state: "No fresh stories in your topics yet" with "Change topics in Settings" and "See Top Stories" actions, plus a note that a broader selection helps.
- Top Stories empty state: "No stories yet — check back soon."

**Story page:** server-rendered title, TLDR, key-point list, image, source, published date, AI-summary disclosure, "Read original", "Open in feed", and "Back". `generateMetadata` sets title, description (= TLDR), canonical URL, and OG/Twitter image (story image if present). Unknown or non-ready ID → 404.

**Saved page:** protected server-rendered list of saved stories with TLDR/preview and remove actions; empty state; unauthenticated access redirects to `/login?next=/saved`.

**Custom interests (M9):** Onboarding and Settings share a `CustomInterestsEditor` — free-form input with autocomplete over active shared interests, “Add interest” action, removable chips, inline validation, and a max of 5 custom interests. Copy makes clear custom interests are extra and **do not count toward onboarding's 1–5 curated desks**. Feed cards whose story comes from a followed custom-interest source show the custom interest label as the chip (falling back to curated subtopic/topic). Disabled interests are hidden from suggestions and feeds.

**Auth:** shadcn form components with React Hook Form + Zod; inline field errors and mapped Appwrite error messages; `next` redirect targets validated as relative paths. Sign-up redirects to onboarding; sign-in to `next` or `/`. Password reset/email verification depend on Appwrite's email configuration.

**shadcn/ui components:** Button, Badge, Skeleton, Sonner, Dialog/Sheet, DropdownMenu, Avatar, Input, Label, Form, Separator, Checkbox, Collapsible/Accordion, ToggleGroup (feed mode switch), ScrollArea where needed.

## 10. Technical conventions

- Next.js App Router, TypeScript strict; Server Components by default, client components only for the feed, forms, and interactive controls. No global state library.
- All Appwrite calls live in `lib/appwrite/*`, `lib/stories/*`, `lib/taxonomy/*`, and `lib/preferences/*`; server-only modules import `server-only`; env vars are validated at startup (`lib/env.ts`).
- LLM code lives only in `functions/process-stories/*` (OpenRouter adapter, prompts, schemas, chain stages) and is unit-testable with fixture HTML/RSS and a fake adapter; the Next.js app has no LLM dependency or key.
- Validate all external input (route params, query params, form data, feed data, LLM output) with Zod; validate URLs before rendering outbound links.
- Feed DTOs contain only UI fields: `id`, `title`, `summary`, `keyPoints`, `url`, `sourceName`, `imageUrl`, `topicName`, `subtopicName`, `publishedAt`. Taxonomy names are resolved server-side from a cached taxonomy map, not duplicated on story documents.
- Package manager: pnpm with committed lockfile (confirm preference). CI runs lint, typecheck, unit tests, and build; Functions have their own typecheck/unit-test scripts.

## 11. Cross-cutting requirements

**Performance** — SSR the first feed page with preferences applied; `priority` image only for the first card; image sizing via `next/image` or a documented alternative if source sites block optimization; private/no-store for personalized pages with index-backed queries; general feed route cacheable with a short TTL; feed JSON kept small (10 cards/page). Target: ingestion to ready within a few minutes, candidate to ready after processing starts within the Function's time budget.

**LLM cost and latency** — OpenRouter model slugs selected from the golden-set evaluation (not just price): Jev 1.16 for classification and Gemini 2.5 Flash Lite for summaries. Low temperature, capped input/output tokens, classification before summarization, no LLM calls for duplicates or insufficient content, bounded concurrency and retries, token accounting. Monitor OpenRouter credits and per-run spend; the measured chain cost is about $0.00030/story.

**AI safety and quality** — untrusted article text is data; prompt-injection resistance, no tools, strict schemas, grounding-oriented prompts, optional grounding check, discipline about not summarizing from headlines alone, and an "AI summary" disclosure. Maintain a small golden evaluation set and review before changing prompts/models. Do not present the summary as reporting by the source; always link to the original.

**Security** — keys server-only and least-privilege; session handled per Appwrite's SSR cookie pattern; Server Actions re-check the session; preferences and bookmarks owner-scoped in Appwrite; server validates topic/subtopic IDs; safe redirects; CORS/platform hostnames for local and production domains; separate dev and prod Appwrite projects; no secrets in client bundles; never log secrets or article text.

**Legal/content** — short AI summaries with attribution, visible source links, and outbound "Read full story"; do not store or republish article bodies; no paywall/auth bypass; respect robots/terms; sources can be disabled from the `sources` collection; article text is sent to OpenRouter and its upstream model provider(s) — note this in the privacy policy and review OpenRouter's routing/data-collection settings.

**Free-source compliance** — Google News RSS, Hacker News Algolia, and the other external feeds are third-party services with their own terms and rate limits; do not scrape their pages or bypass restrictions. Use them as configurable sources with graceful failure/backoff, keep publisher attribution and outbound links to the original article, and prefer direct publisher RSS if an aggregator is unavailable or disallowed. Confirm terms for commercial use before launch.

**Accessibility** — semantic `<article>` per card, proper heading order, semantic list for key points, accessible names on icon buttons, visible focus styles, no keyboard traps, contrast-safe overlays, reduced-motion support, checkbox groups in the topic picker grouped with fieldset/legend, and the 5-topic selection limit announced to assistive tech; feed operable by keyboard.

**Images** — v1 uses feed-provided/OG image URLs with a gradient fallback. If hotlinking proves unreliable, a follow-up copies/resizes images into Appwrite Storage during processing and switches the card to those URLs. Decide during M5 based on real feed results.

## 12. Target project structure

```
app/
  layout.tsx
  page.tsx                    # feed (server shell; personalized/top selection)
  onboarding/page.tsx
  settings/page.tsx
  story/[id]/page.tsx
  saved/page.tsx
  login/page.tsx
  signup/page.tsx
  forgot-password/page.tsx
  api/feed/route.ts
components/
  feed/                       # Feed, StoryCard, actions, states, mode switch
  topics/                     # TopicPicker (shared), TopicCard, SubtopicList
  onboarding/                 # onboarding-specific wrapper/CTA
  settings/                   # settings sections (topics, account)
  auth/                       # forms
  layout/                     # Header, account menu
  ui/                         # shadcn-generated
lib/
  appwrite/                   # browser client, server clients/session helpers, constants
  taxonomy/                   # queries, cached map, selection validation, matching
  preferences/                # queries, server actions, 1–5 topic validation
  stories/                    # queries, DTO mapping, types
  env.ts
  utils.ts
functions/
  ingest-feeds/               # free feeds -> pending candidates
    src/main.ts
    src/adapters/rss.ts       # direct publisher RSS/Atom
    src/adapters/googleNews.ts # Google News RSS + link resolution
    src/adapters/hackerNews.ts # Hacker News Algolia JSON + outbound links
    src/normalize.ts
  process-stories/            # LLM chain worker
    src/main.ts
    src/queue.ts
    src/extract.ts
    src/classify.ts
    src/summarize.ts
    src/chain.ts
    src/prompts.ts
    src/schemas.ts
    src/llm/openrouter.ts
scripts/
  setup-appwrite.ts           # idempotent schema provisioning
  seed-taxonomy.ts
  seed-sources.ts
  seed-stories.ts             # ready stories with TLDR/keyPoints for UI work
  reprocess-stories.ts        # requeue ready stories after prompt/model changes
tests/
  unit/
  e2e/
```

## 13. Milestones and acceptance criteria

Relative effort for one developer. After M0, M1/M2 and M3 can proceed in parallel, and M5's UI can be built against seeded stories. Critical path: M0 → M3 → M4 → M5 → M6 → M7. M0–M3 do not require LLM credentials; M4 does.

| Milestone | Status | Effort | Outcome |
|---|---|---|---|
| M0 Foundations | Done | S–M | Next.js + Tailwind + shadcn scaffold, Appwrite dev project, full schema script, env and SDK clients |
| M1 Auth | Done | S–M | Sign up/in/out, reset, session helpers, protected routes, post-signup onboarding routing |
| M2 Onboarding & settings | Done | M | 15-topic taxonomy seeded; required onboarding (1–5 topics); settings editor without the 5-topic cap; preferences validation |
| M3 Ingestion | Done | M | Sources seeded; `ingest-feeds` creates deduplicated pending candidates; seed stories for UI |
| M4 LLM chain | Done | L | OpenRouter-backed `process-stories` worker with Jev classification, Gemini summaries, validation, retries, fallbacks; tests and evaluation |
| M5 Reels feed | Done (device QA pending) | L | For You / Top Stories feed with SSR + cursor paging, snap cards with TLDR + bullets, states, desktop/keyboard behavior |
| M6 Saves & sharing | Done | S–M | Bookmarks, saved page, share, story page with metadata |
| M7 Hardening & deploy | Next | M | QA/a11y/perf pass, production Functions and secrets, deployment, runbook |
| M8 Scale & caching | Done | M | Taxonomy/Top Stories caching, rate limiting, prefetch reduction, CDN-cached Top feed, optimized For You queries/indexing |
| M9 User-defined interests | Done | M–L | Free-form custom interests (no per-user cap) outside onboarding's 1–5 curated limit, shared on-demand interest sources, preference storage, 3-stream deduplicated feed merge, moderation/global caps |

**M0 — Foundations (done)**
- Scaffold Next.js (TS, App Router), Tailwind, shadcn/ui with dark tokens; fonts; lint/format/typecheck scripts.
- Create Appwrite dev project and platform hostname for localhost.
- Write `scripts/setup-appwrite.ts` to create the database, all collections, attributes, and indexes idempotently; document IDs in env.
- `.env.example`, env validation, Appwrite client modules, server-only guards.
- **Done when:** the app shell runs locally; the setup script succeeds twice in a row; missing env vars fail with a clear message; typecheck/build pass.

**M1 — Auth (done)**
- Sign up, sign in, sign out, forgot/reset password (if email provider configured); session helpers; account menu.
- `/saved`, `/onboarding`, and `/settings` protected by cookie-presence middleware for UX and real `account.get()` validation server-side; redirect preserves validated `next`; sign-up success → `/onboarding`; sign-in returns to `next` or `/`.
- Auth pages built with shadcn forms and Appwrite error mapping.
- **Done when:** an account can be created, the session survives reload, protected routes redirect to login and return after sign-in, sign-out clears the session, and a new sign-up lands on `/onboarding` with no session leaks.

**M2 — Onboarding, settings, and preferences (done)**
- Seed the confirmed 15-topic taxonomy (61 subtopics) with descriptions/keywords.
- Build the shared topic picker used by `/onboarding` and `/settings`: the 15 topic cards, live "x of 5" counter, optional expand/narrow subtopics, accessible checkboxes; a sixth selection is blocked in the UI; Continue/Save is disabled until at least 1 topic is selected.
- Server Action to validate and save preferences: active-only IDs, dedupe, 1–5 distinct parent topics, whole-topic (`topicId`) vs narrowed (`subtopicIds`) storage; derive the user from the session; owner-only document; set `onboardingCompletedAt` on save.
- Server-side onboarding guard: signed-in users without completed onboarding are redirected to `/onboarding` from `/` and `/settings`.
- `/settings` page with the same picker, account details, and sign-out; saving revalidates `/` and returns to the feed.
- Unit tests for selection normalization/validation (cap at 5, subtopic narrowing, minimum 1, inactive filtering) and a basic E2E check of the onboarding guard.
- **Done when:** a new signed-in user is routed to `/onboarding`, can pick 1–5 topics (optionally narrowing subtopics), cannot pick a sixth, and is redirected to `/` after saving; the selections persist and reload; Settings lets them add/remove topics and narrow subtopics within the same limits; the server rejects invalid/inactive IDs, payloads with 6 distinct topics, and empty selections; anonymous access redirects to login; unit tests cover the limits.

**M3 — Ingestion (done)**
- Seed free `sources` (`kind`: `google_news`, `hn_algolia`, `rss`): Google News RSS topic/query feeds covering the 15 topics plus the configured locality, curated Hacker News Algolia queries, and direct publisher/community RSS feeds across general and topic sections; each with a `defaultSubtopicId` and optional `maxAgeHours`.
- Implement `ingest-feeds` adapters: generic RSS/Atom, Google News (redirect resolution + `<source>` publisher attribution), Hacker News Algolia (JSON hits + external link posts); fetch, parse, normalize, dedupe, insert pending candidates with the required raw fields, structured logs, per-source isolation, rate-limit-aware backoff.
- Unit tests for URL canonicalization/hash, HTML stripping, image extraction, date handling, Google News link resolution, and Hacker News JSON/link extraction using fixture feeds; `seed-stories.ts` with ready fixture stories (summary, keyPoints, topic/subtopic) for parallel UI work.
- **Done when:** a manual run inserts unique, recent pending candidates from at least one source of each kind (Google News, Hacker News Algolia, publisher RSS), with publisher attribution resolved where possible; an immediate second run inserts zero duplicates; a broken or rate-limited source does not stop the others; no LLM call occurs; logs report counts per source.

**M4 — LLM chain (done)**
- Implement the OpenRouter adapter (Chat Completions call, JSON output, timeouts, error mapping, usage capture) and the `process-stories` worker: queue claiming, stale-lock reclaim, bounded concurrency, status transitions, backoff, permanent vs transient errors, config errors that fail fast.
- Implement extraction (Readability + feed excerpt fallback, content hash, thin-content rule), classification with taxonomy validation + source-default fallback, summarization with strict output schema, conventional validation/repair, publishing rules.
- Run a small golden-set evaluation over 2–4 low-cost OpenRouter model slugs, pick `LLM_MODEL`, and record the chosen slug; verify request/response shape and provider-routing/data-collection settings against current OpenRouter docs.
- Versioned prompts and `promptVersion`/`llmModel`/token fields; structured logs; `reprocess-stories.ts` script.
- Unit tests with fixture HTML/RSS and a fake adapter covering schema validation, length/bullet limits, taxonomy fallback, repair, retry/backoff, failure classification, lock reclaim, and prompt-injection-oriented fixtures; adapter contract tests with mocked HTTP for success, malformed JSON, 429, 401, 402, and timeout responses, including usage parsing. No real OpenRouter calls in CI.
- A golden-set evaluation (e.g., 10–20 articles) on OpenRouter reviewed for faithfulness, brevity, format, and neutrality, used to select the model slug.
- **Done when:** queued candidates become `ready` with a TLDR ≤ 240 chars and 2–3 bullets ≤ 120 chars and a valid topic/subtopic; the worker publishes nothing without the required fields; transient failures retry with backoff; permanent failures end as `failed`; OpenRouter account/config errors fail fast without burning story attempts; classification falls back to the source default; no full article text is stored; tests and the evaluation review are complete on a representative sample and `LLM_MODEL` is chosen and recorded.

**M5 — Reels feed (done; manual device QA pending)**
- Shared story query supporting (a) Top Stories and (b) the user's preferences (expand followed topics → union with specific subtopics; only `ready` stories; newest first); SSR initial page and `/api/feed` use the same query; personalized responses are private/no-store; Top Stories is cacheable.
- Client feed with scroll-snap, infinite scroll, prefetching, dedupe, loading/error/end states, and personalized empty state with CTAs. Card renders chip, source, time, headline, TLDR, bullets, external link, actions, gradient fallback, AI-summary disclosure.
- For You / Top Stories switch backed by the URL; header links to Settings; signed-out sign-in CTA. Signed-in users always come through onboarding with at least 1 topic (otherwise they are redirected to `/onboarding`).
- Desktop centered layout, keyboard navigation, reduced-motion support, hydration-safe relative time.
- **Done when:** a signed-in user sees only stories matching the selected topics (all subtopics for whole-topic follows, narrowed subtopics for specific follows) while a visitor sees all ready stories; infinite scroll works in both modes and never duplicates; cards fit one viewport on a 360×640 screen and snap correctly on mobile; For You/Top switching and post-save reload work; lint/typecheck/build pass; manual check on iOS Safari and Android Chrome.

**M6 — Saves and sharing (done)**
- Bookmark Server Action with optimistic UI, idempotent create, story-ready validation, and sign-in prompt when logged out.
- `/saved` page with remove and empty state; orphan-safe join.
- Share button (Web Share / clipboard fallback); `/story/[id]` with TLDR, key points, generateMetadata, OG image, AI disclosure, 404, and links.
- **Done when:** a bookmark persists across reloads and appears in `/saved`; removing it works; a shared story link shows correct title/summary/image metadata; signed-out bookmark tap leads through auth and back to the feed.

**M7 — Hardening and deploy (in progress; Appwrite Sites deployed)**
- Responsive QA matrix (small phone, large phone, tablet, desktop); accessibility pass (keyboard, labels, contrast, reduced motion, picker semantics); performance pass including personalized-cache checks.
- Error boundaries and friendly error states; metadata/robots handling for private routes; optional cleanup job and image-storage decision based on M5 findings.
- Production Appwrite project, both Functions deployed with schedules and secrets, platform hostname for the production domain; deploy Next.js; configure secrets.
- Smoke test on production URL; README with setup, env, taxonomy/source seeding, reprocessing, deploy, and troubleshooting.
- **Done when:** the production feed serves real LLM-processed stories matching user preferences, auth/save/share work end to end, smoke tests pass, and the runbook is written.

**M8 — Scale and caching (done)**

Goal: make the read path cheap and predictable before opening the app to more readers.

Request-path fixes:
- Cache the active taxonomy across requests (shared cache or TTL-cached module) instead of two Appwrite `listRows` calls per page/feed request.
- Cache Top Stories (SSR page and `/api/feed?view=top`) with a short CDN-friendly TTL; keep For You responses strictly `private, no-store` and keyed by user/session.
- Remove the blind double prefetch in `FeedExperience`: prefetch the other view only on hover/focus intent, after first paint/idle, or after the first explicit switch. Measure feed API requests per session before/after.
- Add per-IP/session rate limiting to `/api/feed` (and abuse limits on auth-sensitive routes), returning `429` with `Retry-After`; guard against quota/cost blowups.

Query/indexing fixes:
- Replace the For You local-region app-side scan (up to 10 × 100-row chunks per request) with a region-aware indexed query: add a region-aware story key/index (e.g. `status` + `subtopicId` + `region` + `publishedAt`) or split regional Local News subtopics from the main query and merge deterministically with cursor paging.
- Reduce Appwrite calls per feed request (cache taxonomy maps, parallelize independent reads, avoid redundant preference/session reads where safe).
- Keep cursor pagination duplicate-free across filtered pages.

- **Done when:** warm For You/Top feed requests hit a documented low Appwrite-read count (target ≤ 4 reads, no taxonomy re-fetch); Top Stories is served from cache/CDN without DB reads on hits; For You caching never leaks between users; a load test at a defined concurrency (e.g. 50 concurrent feed requests) shows error rate < 1% and recorded p95 latency with before/after numbers; rate limits return 429 with `Retry-After`; pagination tests cover local-region filtering with no duplicates; client prefetch request count is reduced and measured.

**M9 — User-defined interests (done)**

Goal: let readers follow anything they want beyond the curated 15 topics / 61 subtopics, without losing feed quality, predictable LLM/ingest cost, or safety. Curated topics remain the onboarding requirement (1–5); custom interests are separate and **do not count toward the onboarding 1–5 limit**.

Design decisions:
- **Identity/canonicalization:** a custom interest is a free-form label, trimmed and normalized to a slug (`NFKD` lowercase, alphanumeric + hyphen, 2–60 chars; e.g. `Formula 1` → `formula-1`). Shared `interests` rows mean users who type the same interest share one canonical row/source. Validation rejects URLs/control characters/overlong/empty/blocked terms; admin can set `status=disabled`. Rate-limit interest creation per user/IP; cap new-interest creation globally.
- **Limits:** **no per-user cap on custom interests** — readers can add as many as they want, tracked in `preferences.customInterestSlugs` independently of `topicIds`/`subtopicIds` and the curated 1–5 onboarding cap. Global active custom-interest cap (initial 50, configurable) bounds `ingest-feeds` runtime and queue growth, and per-user creation rate limits bound catalog abuse. Onboarding still requires 1–5 curated topics; custom interests are optional extras in onboarding and Settings.
- **Storage/actions:** `interests` shared catalog (`slug`, `label`, optional `query`, `sourceId`, `status`, `createdBy`, timestamps) with public read + validated authenticated create; `sources.interestSlug`; `stories.interestSlug`; `preferences.customInterestSlugs` string[]. Server Action(s) `updateCustomInterests` / validation against active interests, dedupe, cap 5, owner-scoped preferences update, cache invalidation, `revalidatePath`. Interest rows are created by the Server Action via the session client after validation (no client DB calls); admin/Function keys set `sourceId`/`status`.
- **Ingestion:** extend `ingest-feeds` to read active `interests`, create/reuse one shared Google News source per active interest (`interest-<slug>`, query `<label> when:2d`, `itemLimit=8`, `interestSlug`, neutral fallback `defaultSubtopicId=world-geopolitics`), copy `interestSlug` to inserted stories, isolate failures, respect Google rate limits/timeouts, skip/deactivate disabled or unfollowed interests. If active custom interests grow past the single-run ingest budget, shard custom sources across runs/instances and prioritize active followers.
- **Processing:** custom-interest stories go through the existing `process-stories` chain unchanged (Jev classification against curated taxonomy for card placement, Gemini summaries, validation/retries). No per-interest LLM prompt/classification cost; `interestSlug` persists on publish. Queue growth is bounded by the 50-global-interest cap and itemLimit; monitor pending count, run duration, and LLM spend; pause large custom batches or mark custom stories lower priority if needed.
- **Feed query:** For You becomes a 3-stream merge: (A) curated non-local subtopics, (B) regional Local News, (C) custom-interest stories matched by the followed interests' `sourceId`s (or `interestSlug`), using new index `stories.status_source_published`. Extend the opaque cursor to `{a,b,c}` and generalize `mergeFeedStreams` to N streams with stable tie order and **global story-ID dedupe** across streams; when a duplicate from a lower-priority stream is skipped, advance that stream's cursor past it so it is not refetched. Top Stories naturally includes all ready stories; For You responses stay `private, no-store`.
- **DTO/UI:** add optional `interestName` (resolved from followed/tagged `interestSlug`) to `FeedStory`; card chip prefers the custom interest label when present. Onboarding/Settings use a shared `CustomInterestsEditor` with autocomplete from active interests, add/remove chips, no limit counter, and explicit copy that custom interests are extra and don't count toward the 1–5 curated desks.
- **Abuse/moderation:** sanitize labels before constructing Google News query strings (strip search operators/quotes), reject URLs/unsafe terms, rate-limit add/remove mutations, cap active interests/sources, never let users supply arbitrary feed URLs, and support disabling an interest (`status=disabled`) without breaking preferences/feeds (filter inactive slugs at read time).

Implementation notes:
- Applied the schema live (`interests` table with `slug_unique` and `status_created` indexes; `sources.interestSlug`; `stories.interestSlug` + `stories.status_source_published` index; `preferences.customInterestSlugs` array) via `npm run appwrite:setup`.
- `src/lib/interests/`: `validation.ts` (`validateInterestLabel`, `slugifyInterestLabel`, `normalizeInterestSlugList`, global active cap 50, blocklist/charset/URL rejection), `queries.ts` (60s active-interest cache + slug lookup), `actions.ts` (`createOrGetInterest` with session-client create, unique-slug race fallback, per-user creation rate limit, cache clear + revalidation).
- `savePreferences` accepts optional `customInterestSlugs`, normalizes/caps to 5, validates against active interests with a direct-lookup fallback for cross-process cache freshness, stores the array, and invalidates preferences cache.
- `ingest-feeds` reads preferences (paginated) for followed custom-interest slugs, creates/reactivates a shared Google News source per followed active interest (`interest-<slug>`, query `<label> when:2d`, `itemLimit=8`, neutral default subtopic `world-geopolitics`), links `interests.sourceId`, copies `interestSlug` onto story rows, and deactivates sources for unfollowed/disabled interests; active sources are paginated. Deployed as `ingest-feeds` `6b3487252bd8c7a589eb`.
- For You queries a third stream (active followed-interest source IDs via `status_source_published`), cursor payload includes `{a,b,c}`, `mergeFeedStreams` dedupes story IDs globally and advances skipped stream cursors; Top Stories skips stories from disabled interests and only shows labels for active interests; DTO adds optional `interestName`; story card/saved/share story page prefer the custom-interest chip. Onboarding/Settings use `CustomInterestsEditor` (suggestions, chips, add/remove, no per-user cap, copy that interests do not count toward 1–5 curated desks).
- Verified live with a temporary account and cleaned up afterwards: session user created an `interests` row and preferences row; deployed `ingest-feeds` created the shared `interest-formula-1` source, linked the interest row, and inserted 8 stories tagged `interestSlug: formula-1` (itemLimit 8, 100 fetched); with one temporary story marked ready, For You paginated 72 unique sorted stories across 4 pages with no duplicates and returned the custom-interest story with `interestName: Formula 1`. Schema and all temporary test rows/account were removed after verification.
- Tests added: `src/lib/interests/validation.test.ts` (canonicalization, rejection cases, list caps), 3-stream cursor/merge/dedupe cases, and ingestion tests for shared source creation, unfollowed-source deactivation, and `interestSlug` story tagging. Suite is now **83 passing tests**.

- **Done when:** a reader can add free-form interests (no per-user cap) in onboarding and/or Settings without consuming curated 1–5 slots; labels canonicalize/dedupe/reuse shared interests and invalid/disabled/over-cap inputs are rejected server-side and client-side; `ingest-feeds` creates shared interest sources on demand and tags stories with `interestSlug`; For You returns merged curated + regional Local News + custom-interest stories across pages with no duplicates and correct cursor advancement (unit tests for 3-stream merge/dedupe, selection/validation, ingestion custom source creation); Top Stories includes custom-interest stories; UI/accessibility and queue/ingest limits are verified; docs updated.

### Current status and open follow-ups (2026-12-30)

- **Deployed:** both `ingest-feeds` and `process-stories` are enabled hourly in Appwrite. `process-stories` uses Jev 1.16 for classification, Gemini 2.5 Flash Lite for summaries, batch size 80, concurrency 3, and a 150-second run budget inside the 300-second Function timeout.
- **Data snapshot (17:23 UTC):** 809 stories — 71 ready (20 fixtures + 51 LLM-processed), 626 pending, 112 failed. The ready set covers 44 RSS, 7 Hacker News Algolia, and the 20 fixtures. Pending: 493 RSS, 117 Google News, 16 Hacker News. Failed: 110 `robots_disallowed`, 1 `invalid_output`, 1 `article_unavailable`.
- **Validation:** the six-model summary comparison is in README; Jev 1.16 classification validation published 19/19 stories (15 direct choices, 4 source-default fallbacks).
- **Open follow-ups:** Google News link resolution, per-reader Local News region (device location/city autocomplete with generic on-demand city sources), classification confidence storage, batch size 80, and M8 scale/caching are deployed; keep the hourly backlog and Function runtime under review; manual iOS/Android feed QA remains; M5 (reels feed), M6 (saves and sharing), M8 (scale and caching), and M9 (user-defined interests) are complete; M7 (hardening and deploy) is next.

## 14. Testing and QA

**Unit (Node test runner via `tsx --test`)** — `npm test` currently runs 87 passing tests: preference selection normalization (whole-topic vs narrowed-subtopic semantics, dedupe, inactive filtering, onboarding 1–5 cap, Settings full-catalog selection, minimum 1); Local News region resolution/matching; bookmark validation/order helpers and share URL/Web Share/clipboard fallbacks; TTL cache behavior, feed cursor codec, and rate limiting; feed parsing/normalization for RSS/Atom, Google News, and Hacker News Algolia; and the process-stories chain (Zod summary/classification validation, prompt hygiene, OpenRouter and Jev adapter contracts, extraction fallbacks, worker claiming/retries/config errors/stale locks, run budget, and Jev classification with source fallback). M5 added preference-expansion tests (`src/lib/stories/selection.test.ts`); M6 added bookmark/share tests; M8 added cache/cursor/merge/rate-limit tests. M9 added custom-interest label/slug validation (`src/lib/interests/validation.test.ts`), 3-stream cursor/merge/dedupe tests, and ingestion tests for shared-interest source creation, deactivation, and story `interestSlug` tagging. YouTube support added Atom `media:description` fixture coverage, title+description extraction tests, and preference-driven YouTube topic source creation/deactivation tests.

**Chain tests** use fixture HTML/RSS and fake LLM/Jev adapters; no network calls are made in unit tests. Adapter tests mock HTTP for OpenRouter success, malformed responses, 429, 401/402 errors, and timeouts, plus Jev choice/refusal/error responses. Live model validation is run through the deployed Function using `?storyIds=...`; integration tests against a dedicated Appwrite dev/test project are still a target.

**LLM evaluation (manual, on prompt/model changes)** — M4 ran a three-story, six-model single-chain comparison for summary/format reliability and a 19-story Jev classification validation; results are recorded in README. Future prompt/model changes should rerun a golden set (target 10–20 articles) against candidate slugs and check faithfulness, format compliance, neutrality, brevity, and classification accuracy before shipping; spot-check production samples periodically.

**E2E (Playwright, seeded dev project)** — sign up → onboarding (required; pick 1–5 of the 15, sixth blocked, optional subtopic narrowing) → For You feed shows only matching stories → Top Stories switch shows all → Settings → change topics → feed reloads → infinite scroll loads more → bookmark persists after reload → appears in `/saved` → remove → share URL opens story page → sign out → protected routes redirect, and a signed-in user without completed onboarding is redirected to `/onboarding`. Mobile viewport project (e.g., iPhone 14) plus desktop. Touch swipes are approximated; verify real-device behavior manually.

**Manual matrix** — iOS Safari, Android Chrome, desktop Chrome/Firefox/Safari; 360×640, 390×844, tablet, 1440×900. Check dynamic viewport changes, safe areas, image failures, reduced motion, keyboard navigation, picker accessibility, and screen-reader basics.

**Guardrails** — ESLint, `tsc --noEmit`, `next build`, Functions typecheck/tests. The repo is now hosted on GitHub (`master`), but no CI workflow is configured yet.

## 15. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| LLM hallucination or inaccurate bullets | Misleading digests, trust loss | Source-grounded prompts, attribute claims, thin-content rule, validation/optional grounding check, golden-set evaluation, AI-summary disclosure, link to original |
| Prompt injection via article content | Model follows attacker instructions | Delimit untrusted content, instruct model to ignore embedded instructions, no tools, strict schema validation, only validated fields published |
| LLM cost, latency, rate limits, outages | Slow or expensive processing | Jev 1.16 classification + Gemini 2.5 Flash Lite summaries (measured ~$0.00030/story), token caps, dedupe before LLM, bounded concurrency and retries, backoff, batch caps, token accounting, optional budget gate |
| OpenRouter credit exhaustion, key errors, or upstream model availability changes | Processing stalls or spend surprises | Map 429 vs 401/402/404 distinctly in the adapter; fail fast on config errors; monitor credits/usage; pin the model slug from evaluation; optional fallback slugs; review provider routing/data settings |
| Function timeouts / overlapping workers / duplicate processing | Stuck or duplicated stories | Split ingestion/processing, small batches, per-item work, status/lock fields with stale-lock reclaim, bounded attempts, idempotent updates |
| Article extraction blocked (paywall/403), thin content | Missing summaries | Readability extraction with RSS excerpt fallback, mark failed if too thin, source allowlist, do not bypass access controls |
| Search/aggregator sources (Google News/Hacker News Algolia) rate-limit, block, change formats, or have terms limits | Missing stories, ingestion gaps; unresolved Google News links fail as `robots_disallowed` (110 failed at 17:23 UTC) | Per-kind adapters with timeouts/backoff; per-source isolation; direct publisher RSS as fallback/primary; review terms; no scraping of aggregator pages. Resolve Google News links during ingestion or disable unresolved Google News sources. |
| Hourly processing cannot keep pace with ingestion | Pending backlog grows and fresh stories are delayed (626 pending at 17:23 UTC) | Monitor status counts; tune batch/concurrency within the 150-second run budget; run manual backlog batches; trim sources that cannot be processed; add a cleanup/pruning policy if needed |
| Local News locality not configured | Sparse or mislabeled local cards | Deployment-scoped locality config; local Google News queries + local publishers + classifier prior; confirm target city/region before seeding |
| Misclassification or taxonomy drift | Wrong stories in personalization | Jev typed-choice classification with taxonomy criteria, confidence threshold and source-default fallback; versioned prompts; reprocessing script; monitor fallback rate and labels; taxonomy review |
| Sparse For You feed (narrow selection) | Empty feed, low engagement | Allow up to 5 topics, encourage selecting several in onboarding, empty state with Settings / Top Stories, possible "suggested topics" later |
| Personalized cache leakage | Users see others' tailored feed | Private/no-store on personalized responses, session-derived filters, tests covering both modes |
| Topic limit enforced only in the UI | Users bypass the cap, skewed feeds | Same validation in the Server Action (1–5 distinct parent topics, active IDs); unit tests and crafted-payload tests |
| Near-duplicate stories across sources | Repeated coverage | URL dedupe in v1; title-similarity clustering in backlog; cap per source per run |
| M9 custom-interest abuse (spam/offensive/SEO terms in labels/queries) | Bad queries/feeds, moderation load | Server-side validation/canonicalization, allowed charset/length, blocklist, rate limits, admin `status=disabled`, no user-supplied URLs |
| M9 custom interests explode ingest/LLM volume | Ingest timeout, queue backlog, cost | Global active-interest cap (50), creation rate limits, itemLimit 8, shared canonical sources, deactivate unfollowed/disabled interests, monitor ingest duration/backlog/spend, shard later if needed |
| M9 duplicate stories across curated/local/custom streams | Repeated cards or skipped rows on pagination | Global story-ID dedupe in N-stream merge; advance lower-priority stream cursors past skipped duplicates; unit + pagination tests |
| Appwrite plan/function limits, query IN limit, API version differences | Missed runs, rework | Item caps, indexed queries, chunking if taxonomy grows, pin SDK version, TablesDB naming note |
| Scroll-snap and dynamic viewport quirks on mobile | Cards cut off, jumpy scroll | `h-dvh` + safe areas, dedicated scroller, no internal card scrolling, real-device testing, text clamping |
| Hotlinked news images fail or load slowly | Blank/poor cards | Gradient fallback, image validation at ingest/process, Storage mirroring follow-up if needed |
| Auth/SSR cookie complexity | Broken sessions, open redirects | Single session module following official SSR docs, validate `next`, test server/client boundaries |
| Privacy/legal exposure from article text to OpenRouter/upstream providers | Provider terms/non-compliance | Short outputs only, no full-text storage/republish, attribution and links, OpenRouter data-policy/routing review, privacy note, disable sources on request |
| Scope creep (likes, rankings, admin UI) | v1 slips | §2 decisions and backlog; ship M5 before optional features; keep v1 scope to the plan |

## 16. Environment variables (target)

**Next.js**
- `NEXT_PUBLIC_APPWRITE_ENDPOINT`, `NEXT_PUBLIC_APPWRITE_PROJECT_ID`, `NEXT_PUBLIC_APP_URL`
- `APPWRITE_API_KEY` (server-only; current scopes include public content reads plus `users.read`, `users.write`, and `sessions.write` for SSR auth)
- `APPWRITE_DATABASE_ID`
- `APPWRITE_STORIES_COLLECTION_ID`, `APPWRITE_BOOKMARKS_COLLECTION_ID`, `APPWRITE_TOPICS_COLLECTION_ID`, `APPWRITE_SUBTOPICS_COLLECTION_ID`, `APPWRITE_INTERESTS_COLLECTION_ID`, `APPWRITE_PREFERENCES_COLLECTION_ID`

**Function `ingest-feeds`**
- `APPWRITE_DATABASE_ID`, `APPWRITE_STORIES_COLLECTION_ID`, `APPWRITE_SOURCES_COLLECTION_ID`, `APPWRITE_PREFERENCES_COLLECTION_ID`, `APPWRITE_INTERESTS_COLLECTION_ID`
- `FEED_ITEM_LIMIT`, `MAX_AGE_HOURS`

**Function `process-stories`**
- `APPWRITE_DATABASE_ID`, `APPWRITE_STORIES_COLLECTION_ID`, `APPWRITE_SOURCES_COLLECTION_ID`, `APPWRITE_TOPICS_COLLECTION_ID`, `APPWRITE_SUBTOPICS_COLLECTION_ID`, `APPWRITE_ENDPOINT`
- `LLM_PROVIDER=openrouter` (fixed for v1), `LLM_API_KEY` (OpenRouter key), `LLM_MODEL` (`google/gemini-2.5-flash-lite` summaries), `LLM_CLASSIFY_MODEL` (`typesafe/jev-1.16` classification), optional `LLM_BASE_URL` (default `https://openrouter.ai/api/v1`), `LLM_TIMEOUT_MS`, `LLM_MAX_OUTPUT_TOKENS`
- `PROCESS_BATCH_SIZE` (80), `PROCESS_CONCURRENCY` (3), `PROCESS_RUN_BUDGET_MS` (150000), `MAX_ATTEMPTS` (5), `STALE_LOCK_MINUTES` (10), `CLASSIFY_CONFIDENCE_THRESHOLD` (0.6), `FETCH_TIMEOUT_MS` (15000), `CLASSIFY_MAX_CHARS` (2000), `SUMMARIZE_MAX_CHARS` (20000), `ARTICLE_USER_AGENT`
- Runtime-provided by Appwrite: endpoint, project ID, Function dynamic key

`LLM_MODEL` must be a text-generation model and `LLM_CLASSIFY_MODEL` must be a Jev decisions model (for example `typesafe/jev-1.16`); `typesafe/jev-router` is not used.

**Local-only provisioning** — an admin API key with database/collection manage scope for setup and seed scripts; never committed or deployed.

## 17. Next step

M0–M6, M8, and M9 are complete: 15 curated topics including Local News, free ingestion via Google News RSS, Hacker News Algolia, and direct publisher/community RSS, the OpenRouter-backed `process-stories` worker using Jev 1.16 for classification and `google/gemini-2.5-flash-lite` for summaries, the reels feed with SSR + cursor paging, snap cards, states, and keyboard navigation, saves/sharing with bookmarks, `/saved`, share fallback, and `/story/[id]` metadata, scale/caching, and user-defined custom interests with shared on-demand sources and a three-stream For You feed. The app is deployed to Appwrite Sites at https://newsdigest-6b336856.appwrite.network. Remaining M7 hardening items are next. Before or alongside M7: manual iOS/Android device check of the feed and watch the hourly backlog. See [HANDOFF.md](./HANDOFF.md) for completed work, resolved issues, and pending items.
