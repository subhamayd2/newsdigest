import type {
  AdapterOptions,
  AdapterResult,
  CandidateItem,
  ParsedFeed,
  SourceRow,
} from "../types.js";
import { buildCandidate } from "./common.js";

export function extractRssCandidates(
  source: SourceRow,
  feed: ParsedFeed,
  options: AdapterOptions,
): AdapterResult {
  const candidates: CandidateItem[] = [];
  let considered = 0;
  let skipped = 0;

  for (const item of feed.items) {
    if (candidates.length >= options.limit) {
      break;
    }

    considered += 1;

    const candidate = buildCandidate(
      {
        rawUrl: item.link,
        rawTitle: item.title,
        rawPublished: item.published,
        rawSourceName: item.sourceName || source.name || feed.title,
        excerptHtml: item.summaryHtml || item.contentHtml,
        imageUrl: item.imageUrl,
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
      fetched: feed.items.length,
      considered,
      skipped,
      errors: 0,
    },
  };
}
