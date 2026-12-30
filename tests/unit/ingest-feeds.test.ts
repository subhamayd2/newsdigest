import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { extractGoogleNewsCandidates } from "../../functions/ingest-feeds/src/adapters/googleNews.js";
import { extractHackerNewsCandidates } from "../../functions/ingest-feeds/src/adapters/hackerNews.js";
import { extractRssCandidates } from "../../functions/ingest-feeds/src/adapters/rss.js";
import { resolveGoogleNewsUrl } from "../../functions/ingest-feeds/src/fetch.js";
import { parseFeed } from "../../functions/ingest-feeds/src/feed.js";
import {
  resolveIngestConfig,
  runIngestion,
  type IngestTables,
} from "../../functions/ingest-feeds/src/ingest.js";
import {
  canonicalizeUrl,
  extractFirstImageUrl,
  hashUrl,
  isWithinMaxAge,
  parsePublishedDate,
  publisherNameFromUrl,
  resolvePublishedAt,
  stripHtml,
} from "../../functions/ingest-feeds/src/normalize.js";
import type {
  AdapterOptions,
  FetchLike,
  SourceRow,
} from "../../functions/ingest-feeds/src/types.js";

const now = new Date("2026-01-15T12:00:00.000Z");
const baseOptions: AdapterOptions = { limit: 10, now, maxAgeHours: 48 };

const rssSource: SourceRow = {
  $id: "fixture-rss",
  name: "Example Feed",
  feedUrl: "https://example.com/feed.xml",
  kind: "rss",
  siteUrl: "https://example.com/",
  defaultSubtopicId: "technology-consumer-tech",
  active: true,
};

const atomSource: SourceRow = {
  ...rssSource,
  $id: "fixture-atom",
  name: "Example Atom Source",
  feedUrl: "https://example.org/feed.xml",
  siteUrl: "https://example.org/",
};

const googleSource: SourceRow = {
  ...rssSource,
  $id: "fixture-google",
  name: "Google News · Technology",
  feedUrl: "https://news.google.com/rss/search?q=technology",
  kind: "google_news",
  siteUrl: "https://news.google.com/",
};

const hackerNewsSource: SourceRow = {
  ...rssSource,
  $id: "fixture-hacker-news",
  name: "Hacker News · Top stories",
  feedUrl: "https://hn.algolia.com/api/v1/search_by_date",
  kind: "hn_algolia",
  siteUrl: "https://news.ycombinator.com/",
};

function readFixture(name: string): string {
  return fs.readFileSync(path.join(process.cwd(), "tests/fixtures/feeds", name), "utf8");
}

test("canonicalizes URLs, removes tracking, and rejects unsafe values", () => {
  assert.equal(
    canonicalizeUrl("https://Example.COM/news/story/?utm_source=x&utm_medium=y&fbclid=z&id=7#frag"),
    "https://example.com/news/story?id=7",
  );
  assert.equal(canonicalizeUrl("https://example.com/"), "https://example.com");
  assert.equal(
    canonicalizeUrl("https://example.com/path///?a=1&a=2"),
    "https://example.com/path?a=1&a=2",
  );
  assert.equal(canonicalizeUrl("ftp://example.com/x"), null);
  assert.equal(canonicalizeUrl("not a url"), null);
  assert.equal(canonicalizeUrl("https://example.com/very-long-path", 20), null);
});

test("hashes canonical URLs with SHA-256", () => {
  const first = canonicalizeUrl("https://example.com/a/?utm_source=feed#frag");
  const second = canonicalizeUrl("https://example.com/a");
  assert.ok(first && second);

  const firstHash = hashUrl(first);
  assert.match(firstHash, /^[a-f0-9]{64}$/);
  assert.equal(firstHash, hashUrl(second));
  assert.notEqual(firstHash, hashUrl(canonicalizeUrl("https://example.com/b")!));
});

test("strips HTML and decodes common entities", () => {
  const html =
    "<script>alert('x')</script><style>p{}</style><p>Hello <b>world</b> &amp; more</p><p>Caf&eacute; &#8217; quip</p><img src='https://example.com/a.jpg'>";
  assert.equal(stripHtml(html), "Hello world & more Café ’ quip");
});

test("finds the first image, including encoded markup", () => {
  assert.equal(
    extractFirstImageUrl('<p>text</p><img data-x="1" src="https://example.com/a.jpg">'),
    "https://example.com/a.jpg",
  );
  assert.equal(
    extractFirstImageUrl("&lt;img src=&quot;https://example.com/b.png&quot;&gt;"),
    "https://example.com/b.png",
  );
  assert.equal(extractFirstImageUrl("no image here"), undefined);
});

test("parses feed dates and enforces the freshness window", () => {
  assert.equal(
    parsePublishedDate("Thu, 15 Jan 2026 10:00:00 GMT")?.toISOString(),
    "2026-01-15T10:00:00.000Z",
  );
  assert.equal(
    parsePublishedDate("2026-01-15T09:00:00Z")?.toISOString(),
    "2026-01-15T09:00:00.000Z",
  );
  assert.equal(parsePublishedDate("not a date"), null);
  assert.equal(resolvePublishedAt("", now), now);
  assert.equal(isWithinMaxAge(new Date("2026-01-13T12:00:00.000Z"), now, 48), true);
  assert.equal(isWithinMaxAge(new Date("2026-01-13T11:59:59.000Z"), now, 48), false);
});

test("maps publisher domains to display names", () => {
  assert.equal(publisherNameFromUrl("https://www.bbc.com/news/world/story"), "BBC");
  assert.equal(publisherNameFromUrl("https://www.theguardian.com/world/story"), "The Guardian");
  assert.equal(publisherNameFromUrl("https://www.example.com/news/story"), "example.com");
});

test("parses RSS and prioritizes enclosure, media content, then inline images", () => {
  const feed = parseFeed(readFixture("rss.xml"));

  assert.equal(feed.title, "Example Feed");
  assert.equal(feed.items.length, 6);
  assert.equal(feed.items[0].imageUrl, "https://example.com/enclosure.jpg");
  assert.equal(feed.items[1].imageUrl, "https://example.com/media-large.jpg");
  assert.equal(feed.items[2].imageUrl, "https://example.com/og.png");
});

test("normalizes RSS candidates and filters old or incomplete items", () => {
  const result = extractRssCandidates(rssSource, parseFeed(readFixture("rss.xml")), baseOptions);

  assert.equal(result.stats.fetched, 6);
  assert.equal(result.stats.considered, 6);
  assert.equal(result.stats.skipped, 3);
  assert.equal(result.candidates.length, 3);
  assert.deepEqual(result.candidates[0], {
    url: "https://example.com/story?id=1",
    title: "Example & first story",
    sourceName: "Example News",
    rawExcerpt: "Some bold text ’ here & there.",
    imageUrl: "https://example.com/enclosure.jpg",
    publishedAt: "2026-01-15T10:00:00.000Z",
  });
  assert.equal(result.candidates[1].sourceName, "Example Feed");
  assert.equal(result.candidates[1].imageUrl, "https://example.com/media-large.jpg");
  assert.equal(result.candidates[2].imageUrl, "https://example.com/og.png");
});

test("caps candidates per feed at the configured item limit", () => {
  const result = extractRssCandidates(rssSource, parseFeed(readFixture("rss.xml")), {
    ...baseOptions,
    limit: 2,
  });

  assert.equal(result.candidates.length, 2);
  assert.equal(result.stats.fetched, 6);
  assert.equal(result.stats.considered, 2);
});

test("parses Atom entries, alternate links, content HTML, and fallback dates", () => {
  const feed = parseFeed(readFixture("atom.xml"));

  assert.equal(feed.title, "Example Atom");
  assert.equal(feed.link, "https://example.org/");
  assert.equal(feed.items.length, 2);
  assert.equal(feed.items[0].link, "https://example.org/atom-story?utm_medium=feed");
  assert.equal(feed.items[0].imageUrl, "https://example.org/atom.jpg");

  const result = extractRssCandidates(atomSource, feed, baseOptions);
  assert.equal(result.candidates.length, 2);
  assert.equal(result.candidates[0].url, "https://example.org/atom-story");
  assert.equal(result.candidates[0].rawExcerpt, "Atom summary — here.");
  assert.equal(result.candidates[0].publishedAt, "2026-01-15T09:00:00.000Z");
  assert.equal(result.candidates[0].sourceName, "Example Atom Source");
  assert.equal(result.candidates[1].url, "https://example.org/plain");
  assert.equal(result.candidates[1].rawExcerpt, "Plain summary text.");
  assert.equal(result.candidates[1].publishedAt, "2026-01-15T08:00:00.000Z");
});

test("parses YouTube Atom feeds with media descriptions and thumbnails", () => {
  const youtubeSource: SourceRow = {
    ...rssSource,
    $id: "fixture-youtube",
    name: "YouTube · Example News Channel",
    feedUrl: "https://www.youtube.com/feeds/videos.xml?channel_id=UCfixture",
    kind: "rss",
    siteUrl: "https://www.youtube.com/",
  };
  const feed = parseFeed(readFixture("youtube.xml"));
  const result = extractRssCandidates(youtubeSource, feed, baseOptions);

  assert.equal(feed.title, "Example News Channel");
  assert.equal(result.candidates.length, 1);
  assert.equal(result.candidates[0].url, "https://www.youtube.com/watch?v=abc123");
  assert.equal(result.candidates[0].title, "Example video title");
  assert.equal(
    result.candidates[0].rawExcerpt,
    "Line one of the video description. Line two with more detail about what happened.",
  );
  assert.equal(result.candidates[0].imageUrl, "https://i4.ytimg.com/vi/abc123/hqdefault.jpg");
  assert.equal(result.candidates[0].sourceName, "YouTube · Example News Channel");
});

test("resolves Google News links and skips unresolved ones", async () => {
  const feed = parseFeed(readFixture("google-news.xml"));
  const calls: string[] = [];
  const result = await extractGoogleNewsCandidates(googleSource, feed, {
    ...baseOptions,
    resolveConcurrency: 2,
    resolveGoogleUrl: async (url) => {
      calls.push(url);

      if (url.includes("abc123")) {
        return "https://www.bbc.com/news/world/story?utm_source=google&fbclid=abc";
      }

      throw new Error("resolution failed");
    },
  });

  assert.deepEqual(calls.sort(), [
    "https://news.google.com/rss/articles/abc123?oc=5",
    "https://news.google.com/rss/articles/def456?oc=5",
  ]);
  assert.equal(result.stats.fetched, 3);
  assert.equal(result.stats.considered, 3);
  assert.equal(result.stats.skipped, 2);
  assert.equal(result.stats.resolvedGoogleLinks, 1);
  assert.equal(result.stats.unresolvedGoogleLinks, 1);
  assert.equal(result.candidates.length, 1);
  assert.equal(result.candidates[0].url, "https://www.bbc.com/news/world/story");
  assert.equal(result.candidates[0].sourceName, "Example News");
  assert.equal(result.candidates[0].title, "Publisher story one - Example News");
});

test("follows Google News redirects and keeps the original link on failure", async () => {
  const googleUrl = "https://news.google.com/rss/articles/abc123?oc=5";
  const publisherFetch = (async () => ({
    ok: true,
    status: 200,
    url: "https://www.bbc.com/news/world/story",
    body: null,
  })) as unknown as FetchLike;

  assert.equal(
    await resolveGoogleNewsUrl(googleUrl, {
      fetchImpl: publisherFetch,
      timeoutMs: 5_000,
      userAgent: "test",
    }),
    "https://www.bbc.com/news/world/story",
  );

  const googleFetch = (async () => ({
    ok: true,
    status: 200,
    url: googleUrl,
    body: null,
  })) as unknown as FetchLike;

  assert.equal(
    await resolveGoogleNewsUrl(googleUrl, {
      fetchImpl: googleFetch,
      timeoutMs: 5_000,
      userAgent: "test",
    }),
    googleUrl,
  );

  const failingFetch = (async () => {
    throw new Error("network unavailable");
  }) as unknown as FetchLike;

  assert.equal(
    await resolveGoogleNewsUrl(googleUrl, {
      fetchImpl: failingFetch,
      timeoutMs: 5_000,
      userAgent: "test",
    }),
    googleUrl,
  );

  let called = false;
  const neverFetch = (async () => {
    called = true;
    throw new Error("unexpected fetch");
  }) as unknown as FetchLike;

  assert.equal(
    await resolveGoogleNewsUrl("https://example.com/story", {
      fetchImpl: neverFetch,
      timeoutMs: 5_000,
      userAgent: "test",
    }),
    "https://example.com/story",
  );
  assert.equal(called, false);
});

test("decodes Google News interstitial links through batchexecute", async () => {
  const googleUrl = "https://news.google.com/rss/articles/CBMiTESTID?oc=5";
  const publisherUrl = "https://www.thehindu.com/news/national/story/article123.ece";
  const articleHtml =
    '<div data-n-a-id="CBMiTESTID" data-n-a-ts="1798568791" data-n-a-sg="AcrgTEST"></div>';
  const batchexecuteBody =
    ")]}'\n\n" +
    JSON.stringify([
      ["wrb.fr", "Fbv4je", JSON.stringify(["garturlres", publisherUrl, 1]), null, null, null, ""],
    ]);

  const calls: { url: string; method: string; body: unknown }[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, method: init?.method ?? "GET", body: init?.body });

    if (url === googleUrl) {
      return {
        ok: true,
        status: 200,
        url: googleUrl,
        body: null,
        text: async () => articleHtml,
      };
    }

    if (url === "https://news.google.com/_/DotsSplashUi/data/batchexecute") {
      return {
        ok: true,
        status: 200,
        url,
        body: null,
        text: async () => batchexecuteBody,
      };
    }

    throw new Error(`unexpected fetch ${url}`);
  }) as unknown as FetchLike;

  assert.equal(
    await resolveGoogleNewsUrl(googleUrl, {
      fetchImpl,
      timeoutMs: 5_000,
      userAgent: "test",
    }),
    publisherUrl,
  );
  assert.equal(calls.length, 2);
  assert.equal(calls[1].method, "POST");
  assert.match(String(calls[1].body), /Fbv4je/);
  assert.match(String(calls[1].body), /CBMiTESTID/);

  const malformedFetch = (async (input: RequestInfo | URL) => {
    const url = String(input);

    if (url === googleUrl) {
      return {
        ok: true,
        status: 200,
        url: googleUrl,
        body: null,
        text: async () => articleHtml,
      };
    }

    return { ok: true, status: 200, url, body: null, text: async () => "not json" };
  }) as unknown as FetchLike;

  assert.equal(
    await resolveGoogleNewsUrl(googleUrl, {
      fetchImpl: malformedFetch,
      timeoutMs: 5_000,
      userAgent: "test",
    }),
    googleUrl,
  );
});

test("normalizes Hacker News Algolia link posts and skips text or malformed hits", () => {
  const payload: unknown = JSON.parse(readFixture("hacker-news.json"));
  const result = extractHackerNewsCandidates(hackerNewsSource, payload, baseOptions);

  assert.equal(result.stats.fetched, 6);
  assert.equal(result.stats.considered, 6);
  assert.equal(result.stats.skipped, 4);
  assert.equal(result.candidates.length, 2);
  assert.deepEqual(result.candidates[0], {
    url: "https://www.bbc.com/news/articles/abc?id=7",
    title: "BBC reports on the new battery plant",
    sourceName: "BBC",
    publishedAt: "2026-01-15T10:00:00.000Z",
  });
  assert.equal(result.candidates[1].url, "https://www.theguardian.com/world/story");
  assert.equal(result.candidates[1].sourceName, "The Guardian");
  assert.equal(result.candidates[1].publishedAt, "2026-01-15T07:00:00.000Z");

  const limited = extractHackerNewsCandidates(hackerNewsSource, payload, {
    ...baseOptions,
    limit: 1,
  });
  assert.equal(limited.candidates.length, 1);
  assert.equal(limited.stats.considered, 1);
});

test("rejects malformed Hacker News payloads", () => {
  assert.throws(() => extractHackerNewsCandidates(hackerNewsSource, {}, baseOptions), /hits/);
  assert.throws(
    () => extractHackerNewsCandidates(hackerNewsSource, { hits: "nope" }, baseOptions),
    /hits/,
  );
});

test("rejects empty and unsupported feed documents", () => {
  assert.throws(() => parseFeed(""), /empty/);
  assert.throws(() => parseFeed("<html><body>not a feed</body></html>"), /Unsupported/);
});

type FakeRow = Record<string, unknown>;
type FakeWrite = { tableId: string; rowId: string; data: FakeRow };

function createFakeTables(seed: {
  sources?: FakeRow[];
  preferences?: FakeRow[];
  interests?: FakeRow[];
  topics?: FakeRow[];
  subtopics?: FakeRow[];
}) {
  const created: FakeWrite[] = [];
  const updated: FakeWrite[] = [];

  const tables = {
    async listRows({ tableId }: { tableId: string }) {
      const rows =
        tableId === "sources"
          ? (seed.sources ?? [])
          : tableId === "preferences"
            ? (seed.preferences ?? [])
            : tableId === "interests"
              ? (seed.interests ?? [])
              : tableId === "topics"
                ? (seed.topics ?? [])
                : tableId === "subtopics"
                  ? (seed.subtopics ?? [])
                  : [];
      return { rows, total: rows.length };
    },
    async createRow({ tableId, rowId, data }: { tableId: string; rowId: string; data: FakeRow }) {
      created.push({ tableId, rowId, data });
      return { $id: rowId, ...data };
    },
    async updateRow({ tableId, rowId, data }: { tableId: string; rowId: string; data: FakeRow }) {
      updated.push({ tableId, rowId, data });
      return { $id: rowId, ...data };
    },
  } as unknown as IngestTables;

  return { tables, created, updated };
}

const ingestConfig = resolveIngestConfig({ APPWRITE_DATABASE_ID: "test-db" });

test("creates a shared Google News source for a followed custom interest", async () => {
  const { tables, created, updated } = createFakeTables({
    preferences: [{ customInterestSlugs: ["formula-1"] }],
    interests: [
      {
        $id: "interest-row-1",
        slug: "formula-1",
        label: "Formula 1",
        status: "active",
      },
    ],
  });
  let fetchCalls = 0;

  const summary = await runIngestion({
    tables,
    config: ingestConfig,
    now,
    sourceId: "__none__",
    fetchImpl: async () => {
      fetchCalls += 1;
      throw new Error("should not fetch");
    },
  });

  assert.equal(fetchCalls, 0);
  assert.equal(summary.sources.length, 0);

  const sourceWrite = created.find((write) => write.tableId === "sources");
  assert.ok(sourceWrite);
  assert.equal(sourceWrite.rowId, "interest-formula-1");
  assert.deepEqual(sourceWrite.data, {
    name: "Interest · Formula 1",
    feedUrl: `https://news.google.com/rss/search?q=${encodeURIComponent("Formula 1 when:2d")}&hl=en-IN&gl=IN&ceid=IN:en`,
    kind: "google_news",
    siteUrl: "https://news.google.com/",
    defaultSubtopicId: "world-geopolitics",
    interestSlug: "formula-1",
    itemLimit: 8,
    active: true,
  });

  const interestLink = updated.find(
    (write) => write.tableId === "interests" && write.rowId === "interest-row-1",
  );
  assert.ok(interestLink);
  assert.equal(interestLink.data.sourceId, "interest-formula-1");
});

test("creates YouTube Google News sources for followed curated topics", async () => {
  const { tables, created } = createFakeTables({
    preferences: [{ topicIds: ["technology"], subtopicIds: ["science-space"] }],
    topics: [
      { $id: "technology", name: "Technology", active: true },
      { $id: "science", name: "Science", active: true },
    ],
    subtopics: [
      { $id: "technology-software", topicId: "technology", active: true },
      { $id: "science-space", topicId: "science", active: true },
    ],
  });

  await runIngestion({
    tables,
    config: ingestConfig,
    now,
    sourceId: "__none__",
    fetchImpl: async () => {
      throw new Error("should not fetch");
    },
  });

  const youtubeSources = created.filter(
    (write) => write.tableId === "sources" && write.rowId.startsWith("youtube-"),
  );

  assert.deepEqual(youtubeSources.map((write) => write.rowId).sort(), [
    "youtube-science",
    "youtube-technology",
  ]);

  const tech = youtubeSources.find((write) => write.rowId === "youtube-technology");
  assert.ok(tech);
  assert.deepEqual(tech.data, {
    name: "YouTube · Technology",
    feedUrl: `https://news.google.com/rss/search?q=${encodeURIComponent("site:youtube.com Technology when:2d")}&hl=en-IN&gl=IN&ceid=IN:en`,
    kind: "google_news",
    siteUrl: "https://www.youtube.com/",
    defaultSubtopicId: "technology-software",
    itemLimit: 4,
    active: true,
  });

  const science = youtubeSources.find((write) => write.rowId === "youtube-science");
  assert.ok(science);
  assert.equal(science.data.defaultSubtopicId, "science-space");
});

test("deactivates YouTube topic sources that nobody follows", async () => {
  const { tables, updated } = createFakeTables({
    sources: [
      {
        $id: "youtube-technology",
        name: "YouTube · Technology",
        feedUrl: "https://news.google.com/rss/search?q=site%3Ayoutube.com+Technology",
        kind: "google_news",
        siteUrl: "https://www.youtube.com/",
        defaultSubtopicId: "technology-software",
        itemLimit: 4,
        active: true,
      },
    ],
    preferences: [{}],
    topics: [{ $id: "technology", name: "Technology", active: true }],
    subtopics: [{ $id: "technology-software", topicId: "technology", active: true }],
  });

  await runIngestion({
    tables,
    config: ingestConfig,
    now,
    sourceId: "__none__",
    fetchImpl: async () => {
      throw new Error("should not fetch");
    },
  });

  assert.ok(
    updated.some(
      (write) =>
        write.tableId === "sources" &&
        write.rowId === "youtube-technology" &&
        write.data.active === false,
    ),
  );
});

test("deactivates custom-interest sources that nobody follows", async () => {
  const { tables, created, updated } = createFakeTables({
    sources: [
      {
        $id: "interest-old-topic",
        name: "Interest · Old topic",
        feedUrl: "https://news.google.com/rss/search?q=old",
        kind: "google_news",
        siteUrl: "https://news.google.com/",
        defaultSubtopicId: "world-geopolitics",
        interestSlug: "old-topic",
        active: true,
      },
    ],
    interests: [{ $id: "interest-row-old", slug: "old-topic", label: "Old", status: "active" }],
  });

  await runIngestion({
    tables,
    config: ingestConfig,
    now,
    sourceId: "__none__",
    fetchImpl: async () => {
      throw new Error("should not fetch");
    },
  });

  assert.equal(created.length, 0);
  assert.ok(
    updated.some(
      (write) =>
        write.tableId === "sources" &&
        write.rowId === "interest-old-topic" &&
        write.data.active === false,
    ),
  );
});

test("tags ingested custom-interest stories with interestSlug", async () => {
  const { tables, created } = createFakeTables({
    sources: [
      {
        $id: "interest-formula-1",
        name: "Interest · Formula 1",
        feedUrl: "https://example.com/interest.xml",
        kind: "rss",
        siteUrl: "https://example.com/",
        defaultSubtopicId: "world-geopolitics",
        interestSlug: "formula-1",
        active: true,
      },
    ],
    preferences: [{ customInterestSlugs: ["formula-1"] }],
    interests: [
      {
        $id: "interest-row-1",
        slug: "formula-1",
        label: "Formula 1",
        status: "active",
        sourceId: "interest-formula-1",
      },
    ],
  });

  const summary = await runIngestion({
    tables,
    config: ingestConfig,
    now,
    fetchImpl: (async (url: RequestInfo | URL) => ({
      ok: true,
      status: 200,
      url: String(url),
      body: null,
      text: async () => readFixture("rss.xml"),
    })) as unknown as FetchLike,
  });

  assert.equal(summary.totals.inserted, 3);
  const storyWrites = created.filter((write) => write.tableId === "stories");
  assert.equal(storyWrites.length, 3);
  assert.ok(storyWrites.every((write) => write.data.interestSlug === "formula-1"));
});
