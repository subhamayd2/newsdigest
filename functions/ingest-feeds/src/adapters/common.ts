import {
  canonicalizeUrl,
  isWithinMaxAge,
  normalizeExcerpt,
  normalizeHttpUrl,
  normalizeSourceName,
  normalizeTitle,
  resolvePublishedAt,
} from "../normalize.js";
import type { AdapterOptions, CandidateItem } from "../types.js";

export type CandidateInput = {
  rawUrl: string;
  rawTitle: string;
  rawPublished: string;
  rawSourceName: string;
  excerptHtml?: string;
  imageUrl?: string;
};

export function buildCandidate(
  input: CandidateInput,
  options: AdapterOptions,
): CandidateItem | null {
  const title = normalizeTitle(input.rawTitle);

  if (!title || !input.rawUrl) {
    return null;
  }

  const publishedAt = resolvePublishedAt(input.rawPublished, options.now);

  if (!isWithinMaxAge(publishedAt, options.now, options.maxAgeHours)) {
    return null;
  }

  const url = canonicalizeUrl(input.rawUrl);

  if (!url) {
    return null;
  }

  const sourceName = normalizeSourceName(input.rawSourceName) || "News Digest";
  const rawExcerpt = input.excerptHtml ? normalizeExcerpt(input.excerptHtml) : "";
  const imageUrl = normalizeHttpUrl(input.imageUrl, 2048) ?? undefined;

  return {
    url,
    title,
    sourceName,
    ...(rawExcerpt ? { rawExcerpt } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    publishedAt: publishedAt.toISOString(),
  };
}
