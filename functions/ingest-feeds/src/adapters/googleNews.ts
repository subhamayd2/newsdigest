import { mapWithConcurrency } from "../async.js";
import {
  canonicalizeUrl,
  isWithinMaxAge,
  normalizeTitle,
  publisherNameFromUrl,
  resolvePublishedAt,
} from "../normalize.js";
import type {
  AdapterOptions,
  AdapterResult,
  ParsedFeed,
  ParsedFeedItem,
  SourceRow,
} from "../types.js";
import { buildCandidate } from "./common.js";

export type GoogleNewsAdapterOptions = AdapterOptions & {
  resolveGoogleUrl: (url: string) => Promise<string>;
  resolveConcurrency: number;
};

export async function extractGoogleNewsCandidates(
  source: SourceRow,
  feed: ParsedFeed,
  options: GoogleNewsAdapterOptions,
): Promise<AdapterResult> {
  const eligible: ParsedFeedItem[] = [];
  let considered = 0;
  let skipped = 0;

  for (const item of feed.items) {
    if (eligible.length >= options.limit) {
      break;
    }

    considered += 1;

    const title = normalizeTitle(item.title);
    const publishedAt = resolvePublishedAt(item.published, options.now);

    if (
      !title ||
      !canonicalizeUrl(item.link) ||
      !isWithinMaxAge(publishedAt, options.now, options.maxAgeHours)
    ) {
      skipped += 1;
      continue;
    }

    eligible.push(item);
  }

  const resolvedEntries = await mapWithConcurrency(
    eligible,
    options.resolveConcurrency,
    async (item) => {
      let targetUrl = item.link;
      let resolved = false;

      try {
        const resolvedUrl = await options.resolveGoogleUrl(item.link);

        if (
          typeof resolvedUrl === "string" &&
          resolvedUrl.trim() !== "" &&
          resolvedUrl !== item.link
        ) {
          targetUrl = resolvedUrl;
          resolved = true;
        }
      } catch {
        // Resolution is best-effort; unresolved links are skipped below.
      }

      if (!resolved) {
        return { candidate: null, resolved: false };
      }

      const rawSourceName =
        item.sourceName || publisherNameFromUrl(targetUrl) || source.name || feed.title;

      const candidate = buildCandidate(
        {
          rawUrl: targetUrl,
          rawTitle: item.title,
          rawPublished: item.published,
          rawSourceName,
          excerptHtml: item.summaryHtml || item.contentHtml,
          imageUrl: item.imageUrl,
        },
        options,
      );

      return { candidate, resolved };
    },
  );

  const candidates = resolvedEntries.flatMap((entry) => (entry.candidate ? [entry.candidate] : []));
  const resolvedCount = resolvedEntries.filter((entry) => entry.resolved).length;
  const unresolvedCount = resolvedEntries.filter((entry) => !entry.resolved).length;
  const failedAfterResolution = resolvedEntries.filter(
    (entry) => entry.resolved && !entry.candidate,
  ).length;

  return {
    candidates,
    stats: {
      fetched: feed.items.length,
      considered,
      skipped: skipped + unresolvedCount + failedAfterResolution,
      errors: 0,
      resolvedGoogleLinks: resolvedCount,
      unresolvedGoogleLinks: unresolvedCount,
    },
  };
}
