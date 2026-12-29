import { publisherNameFromUrl } from "../normalize.js";
import type { AdapterOptions, AdapterResult, CandidateItem, SourceRow } from "../types.js";
import { buildCandidate } from "./common.js";

type HackerNewsHit = {
  title?: unknown;
  url?: unknown;
  created_at?: unknown;
};

/**
 * Parses a Hacker News Algolia `search_by_date` response. Story link posts
 * carry an external url; Ask HN/self posts have no url and are skipped.
 */
export function extractHackerNewsCandidates(
  source: SourceRow,
  payload: unknown,
  options: AdapterOptions,
): AdapterResult {
  const hits =
    typeof payload === "object" &&
    payload !== null &&
    Array.isArray((payload as { hits?: unknown }).hits)
      ? (payload as { hits: unknown[] }).hits
      : null;

  if (!hits) {
    throw new Error("Invalid Hacker News response: missing hits list");
  }

  const candidates: CandidateItem[] = [];
  let considered = 0;
  let skipped = 0;

  for (const rawHit of hits) {
    if (candidates.length >= options.limit) {
      break;
    }

    considered += 1;

    if (typeof rawHit !== "object" || rawHit === null) {
      skipped += 1;
      continue;
    }

    const hit = rawHit as HackerNewsHit;
    const title = typeof hit.title === "string" ? hit.title : "";
    const url = typeof hit.url === "string" ? hit.url : "";
    const createdAt = typeof hit.created_at === "string" ? hit.created_at : "";

    if (!title || !url) {
      skipped += 1;
      continue;
    }

    const candidate = buildCandidate(
      {
        rawUrl: url,
        rawTitle: title,
        rawPublished: createdAt,
        rawSourceName: publisherNameFromUrl(url) || source.name,
      },
      options,
    );

    if (candidate) {
      candidates.push(candidate);
    } else {
      skipped += 1;
    }
  }

  return {
    candidates,
    stats: {
      fetched: hits.length,
      considered,
      skipped,
      errors: 0,
    },
  };
}
