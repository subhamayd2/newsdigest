export type SourceKind = "rss" | "google_news" | "hn_algolia";

export type SourceRow = {
  $id: string;
  name: string;
  feedUrl: string;
  kind: SourceKind | string;
  siteUrl: string;
  defaultSubtopicId: string;
  region?: string | null;
  interestSlug?: string | null;
  logoUrl?: string | null;
  active: boolean;
  lastFetchedAt?: string | null;
  lastError?: string | null;
  maxAgeHours?: number | null;
  itemLimit?: number | null;
};

export type ParsedFeedItem = {
  title: string;
  link: string;
  summaryHtml: string;
  contentHtml: string;
  published: string;
  sourceName: string;
  imageUrl?: string;
};

export type ParsedFeed = {
  title: string;
  link: string;
  items: ParsedFeedItem[];
};

export type CandidateItem = {
  url: string;
  title: string;
  sourceName: string;
  rawExcerpt?: string;
  imageUrl?: string;
  publishedAt: string;
};

export type AdapterStats = {
  fetched: number;
  considered: number;
  skipped: number;
  errors: number;
  resolvedGoogleLinks?: number;
  unresolvedGoogleLinks?: number;
};

export type AdapterResult = {
  candidates: CandidateItem[];
  stats: AdapterStats;
};

export type AdapterOptions = {
  limit: number;
  now: Date;
  maxAgeHours: number;
};

export type FetchLike = typeof fetch;
