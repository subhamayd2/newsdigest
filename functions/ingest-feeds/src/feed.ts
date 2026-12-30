import { XMLParser } from "fast-xml-parser";

import { extractFirstImageUrl, isImageUrl, normalizeHttpUrl } from "./normalize.js";
import type { ParsedFeed, ParsedFeedItem } from "./types.js";

type UnknownRecord = Record<string, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  parseTagValue: false,
  trimValues: true,
  processEntities: true,
  htmlEntities: true,
});

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asArray(value: unknown): unknown[] {
  if (value === undefined || value === null) {
    return [];
  }

  return Array.isArray(value) ? value : [value];
}

function textOf(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }

  if (typeof value === "number") {
    return String(value);
  }

  if (Array.isArray(value)) {
    return value.map(textOf).filter(Boolean).join(" ").trim();
  }

  if (isRecord(value)) {
    if ("#text" in value) {
      return textOf(value["#text"]);
    }

    if ("#cdata" in value) {
      return textOf(value["#cdata"]);
    }
  }

  return "";
}

function attrOf(node: unknown, name: string): string | undefined {
  if (!isRecord(node)) {
    return undefined;
  }

  const value = node[`@_${name}`];

  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  return undefined;
}

function extractLink(value: unknown): string {
  if (typeof value === "string") {
    return value.trim();
  }

  if (Array.isArray(value)) {
    const records = value.filter(isRecord);
    const alternate = records.find((record) => {
      const rel = attrOf(record, "rel");
      return !rel || rel === "alternate";
    });
    return extractLink(alternate ?? records[0]);
  }

  if (isRecord(value)) {
    const href = attrOf(value, "href");

    if (href) {
      return href.trim();
    }

    return textOf(value).trim();
  }

  return "";
}

function extractSourceName(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }

  if (Array.isArray(value)) {
    return extractSourceName(value.find(isRecord) ?? value[0]);
  }

  if (isRecord(value)) {
    if ("title" in value) {
      return textOf(value.title);
    }

    if ("#text" in value) {
      return textOf(value["#text"]);
    }
  }

  return textOf(value);
}

function imageCandidate(
  rawUrl: unknown,
  type: string | undefined,
  medium: string | undefined,
): string | undefined {
  if (typeof rawUrl !== "string") {
    return undefined;
  }

  const url = normalizeHttpUrl(rawUrl, 2048);

  if (!url) {
    return undefined;
  }

  const lowerType = type?.toLowerCase();
  const lowerMedium = medium?.toLowerCase();
  const looksLikeImage =
    lowerType?.startsWith("image/") || lowerMedium === "image" || isImageUrl(url);

  return looksLikeImage ? url : undefined;
}

function pickEnclosure(value: unknown): string | undefined {
  for (const entry of asArray(value)) {
    if (typeof entry === "string") {
      const url = imageCandidate(entry, undefined, undefined);

      if (url) {
        return url;
      }

      continue;
    }

    if (!isRecord(entry)) {
      continue;
    }

    const url = imageCandidate(
      attrOf(entry, "url") ?? attrOf(entry, "href"),
      attrOf(entry, "type"),
      attrOf(entry, "medium"),
    );

    if (url) {
      return url;
    }
  }

  return undefined;
}

function pickAtomEnclosure(value: unknown): string | undefined {
  for (const entry of asArray(value)) {
    if (!isRecord(entry) || attrOf(entry, "rel") !== "enclosure") {
      continue;
    }

    const url = imageCandidate(
      attrOf(entry, "href"),
      attrOf(entry, "type"),
      attrOf(entry, "medium"),
    );

    if (url) {
      return url;
    }
  }

  return undefined;
}

function pickMediaContent(value: unknown): string | undefined {
  const candidates: { url: string; width: number }[] = [];

  for (const entry of asArray(value)) {
    if (!isRecord(entry)) {
      continue;
    }

    const url = imageCandidate(
      attrOf(entry, "url"),
      attrOf(entry, "type"),
      attrOf(entry, "medium"),
    );

    if (!url) {
      continue;
    }

    const width = Number(attrOf(entry, "width") ?? "");
    candidates.push({ url, width: Number.isFinite(width) ? width : 0 });
  }

  candidates.sort((left, right) => right.width - left.width);
  return candidates[0]?.url;
}

function pickThumbnail(value: unknown): string | undefined {
  const candidates: { url: string; width: number }[] = [];

  for (const entry of asArray(value)) {
    if (!isRecord(entry)) {
      continue;
    }

    const url = normalizeHttpUrl(attrOf(entry, "url"), 2048);

    if (!url) {
      continue;
    }

    const width = Number(attrOf(entry, "width") ?? "");
    candidates.push({ url, width: Number.isFinite(width) ? width : 0 });
  }

  candidates.sort((left, right) => right.width - left.width);
  return candidates[0]?.url;
}

function parseItem(item: UnknownRecord, format: "rss" | "atom" | "rdf"): ParsedFeedItem {
  const groups = asArray(item["media:group"]).filter(isRecord);
  const mediaTitle = textOf(groups.flatMap((group) => asArray(group["media:title"])));
  const mediaDescription = textOf(groups.flatMap((group) => asArray(group["media:description"])));
  const summaryHtml =
    textOf(format === "atom" ? item.summary : item.description) || mediaDescription;
  const contentHtml = textOf(format === "atom" ? item.content : item["content:encoded"]);
  const published = textOf(item.pubDate ?? item.published ?? item.updated ?? item["dc:date"]);
  const mediaContent =
    item["media:content"] ?? groups.flatMap((group) => asArray(group["media:content"]));
  const mediaThumbnail =
    item["media:thumbnail"] ?? groups.flatMap((group) => asArray(group["media:thumbnail"]));

  let link = extractLink(item.link);

  if (!link && format !== "atom") {
    const guid = isRecord(item.guid)
      ? attrOf(item.guid, "isPermaLink") === "false"
        ? ""
        : textOf(item.guid)
      : textOf(item.guid);

    if (/^https?:\/\//i.test(guid)) {
      link = guid;
    }
  }

  const imageUrl =
    pickEnclosure(item.enclosure) ??
    pickAtomEnclosure(item.link) ??
    pickMediaContent(mediaContent) ??
    pickThumbnail(mediaThumbnail) ??
    extractFirstImageUrl(contentHtml) ??
    extractFirstImageUrl(summaryHtml);

  return {
    title: textOf(item.title) || mediaTitle,
    link,
    summaryHtml,
    contentHtml,
    published,
    sourceName: extractSourceName(item.source),
    ...(imageUrl ? { imageUrl } : {}),
  };
}

export function parseFeed(xml: string): ParsedFeed {
  if (typeof xml !== "string" || xml.trim() === "") {
    throw new Error("Feed response was empty");
  }

  let document: unknown;

  try {
    document = parser.parse(xml);
  } catch (error) {
    throw new Error(`Invalid feed XML: ${error instanceof Error ? error.message : "parse error"}`);
  }

  if (!isRecord(document)) {
    throw new Error("Unsupported feed format");
  }

  const rss = isRecord(document.rss) ? document.rss : undefined;
  const rssChannel = rss ? asArray(rss.channel).find(isRecord) : undefined;

  if (rssChannel) {
    return {
      title: textOf(rssChannel.title),
      link: extractLink(rssChannel.link),
      items: asArray(rssChannel.item)
        .filter(isRecord)
        .map((item) => parseItem(item, "rss")),
    };
  }

  const atom = isRecord(document.feed) ? document.feed : undefined;

  if (atom) {
    return {
      title: textOf(atom.title),
      link: extractLink(atom.link),
      items: asArray(atom.entry)
        .filter(isRecord)
        .map((item) => parseItem(item, "atom")),
    };
  }

  const rdf = isRecord(document["rdf:RDF"]) ? document["rdf:RDF"] : undefined;

  if (rdf) {
    const channel = asArray(rdf.channel).find(isRecord);
    return {
      title: channel ? textOf(channel.title) : "",
      link: channel ? extractLink(channel.link) : "",
      items: asArray(rdf.item)
        .filter(isRecord)
        .map((item) => parseItem(item, "rdf")),
    };
  }

  throw new Error("Unsupported feed format");
}
