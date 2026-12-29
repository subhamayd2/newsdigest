import { createHash } from "node:crypto";

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  bull: "•",
  middot: "·",
  copy: "©",
  reg: "®",
  trade: "™",
  euro: "€",
  pound: "£",
  yen: "¥",
  cent: "¢",
  deg: "°",
  times: "×",
  divide: "÷",
  laquo: "«",
  raquo: "»",
  shy: "",
  zwj: "",
  zwnj: "",
  aacute: "á",
  eacute: "é",
  iacute: "í",
  oacute: "ó",
  uacute: "ú",
  agrave: "à",
  egrave: "è",
  igrave: "ì",
  ograve: "ò",
  ugrave: "ù",
  auml: "ä",
  euml: "ë",
  iuml: "ï",
  ouml: "ö",
  uuml: "ü",
  ccedil: "ç",
  ntilde: "ñ",
  szlig: "ß",
};

const TRACKING_PARAMS = new Set([
  "fbclid",
  "gclid",
  "mc_cid",
  "mc_eid",
  "igshid",
  "yclid",
  "at_medium",
  "at_campaign",
  "cmpid",
]);

const IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "gif", "webp", "avif", "bmp", "svg"]);

const PUBLISHER_BY_DOMAIN: Record<string, string> = {
  "bbc.com": "BBC",
  "bbc.co.uk": "BBC",
  "theguardian.com": "The Guardian",
  "nytimes.com": "The New York Times",
  "reuters.com": "Reuters",
  "apnews.com": "Associated Press",
  "thehindu.com": "The Hindu",
  "indianexpress.com": "The Indian Express",
  "ndtv.com": "NDTV",
  "livemint.com": "Mint",
  "semafor.com": "Semafor",
  "techcrunch.com": "TechCrunch",
  "theverge.com": "The Verge",
  "wired.com": "Wired",
  "arstechnica.com": "Ars Technica",
  "nature.com": "Nature",
  "sciencedaily.com": "ScienceDaily",
  "espn.com": "ESPN",
  "variety.com": "Variety",
  "hollywoodreporter.com": "The Hollywood Reporter",
  "news.ycombinator.com": "Hacker News",
  "youtube.com": "YouTube",
  "youtu.be": "YouTube",
  "npr.org": "NPR",
  "aljazeera.com": "Al Jazeera",
  "cnbc.com": "CNBC",
  "bloomberg.com": "Bloomberg",
  "ft.com": "Financial Times",
  "washingtonpost.com": "The Washington Post",
  "economictimes.indiatimes.com": "The Economic Times",
  "timesofindia.indiatimes.com": "The Times of India",
  "hindustantimes.com": "Hindustan Times",
  "news18.com": "News18",
  "firstpost.com": "Firstpost",
  "scroll.in": "Scroll.in",
  "thewire.in": "The Wire",
  "theprint.in": "The Print",
  "business-standard.com": "Business Standard",
  "financialexpress.com": "The Financial Express",
  "moneycontrol.com": "Moneycontrol",
  "indiatoday.in": "India Today",
};

const PUBLISHER_ENTRIES = Object.entries(PUBLISHER_BY_DOMAIN).sort(
  ([left], [right]) => right.length - left.length,
);

function decodeOnce(input: string): string {
  return input
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (match, body: string) => {
      const codePoint =
        body[0]?.toLowerCase() === "x"
          ? Number.parseInt(body.slice(1), 16)
          : Number.parseInt(body, 10);

      if (!Number.isInteger(codePoint) || codePoint <= 0 || codePoint > 0x10ffff) {
        return match;
      }

      try {
        return String.fromCodePoint(codePoint);
      } catch {
        return match;
      }
    })
    .replace(
      /&([a-z][a-z0-9]+);/gi,
      (match, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? match,
    );
}

export function decodeHtmlEntities(input: string, passes = 1): string {
  let result = input;

  for (let index = 0; index < passes; index += 1) {
    const decoded = decodeOnce(result);

    if (decoded === result) {
      break;
    }

    result = decoded;
  }

  return result;
}

export function stripHtml(input: string): string {
  if (!input) {
    return "";
  }

  let text = decodeHtmlEntities(input, 2);
  text = text.replace(/<!--[\s\S]*?-->/g, " ");
  text = text.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");
  text = text.replace(/<br\s*\/?>/gi, " ");
  text = text.replace(/<[^>]+>/g, " ");
  text = decodeHtmlEntities(text, 2);

  return text.replace(/\s+/g, " ").trim();
}

export function truncateText(value: string, maxLength: number): string {
  const trimmed = value.trim();

  if (trimmed.length <= maxLength) {
    return trimmed;
  }

  return trimmed.slice(0, maxLength).trimEnd();
}

export function normalizeTitle(value: string): string {
  return truncateText(stripHtml(value), 300);
}

export function normalizeSourceName(value: string): string {
  return truncateText(stripHtml(value), 120);
}

export function normalizeExcerpt(value: string): string {
  return truncateText(stripHtml(value), 1000);
}

export function canonicalizeUrl(raw: string, maxLength = 2048): string | null {
  if (typeof raw !== "string" || raw.trim() === "") {
    return null;
  }

  let url: URL;

  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return null;
  }

  url.hash = "";

  const keptParams = new URLSearchParams();

  for (const [key, value] of url.searchParams) {
    const lowerKey = key.toLowerCase();

    if (lowerKey.startsWith("utm_") || TRACKING_PARAMS.has(lowerKey)) {
      continue;
    }

    keptParams.append(key, value);
  }

  const search = keptParams.toString();
  const pathname = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : "";
  const result = `${url.origin}${pathname}${search ? `?${search}` : ""}`;

  return result.length <= maxLength ? result : null;
}

export function hashUrl(canonicalUrl: string): string {
  return createHash("sha256").update(canonicalUrl).digest("hex");
}

export function normalizeHttpUrl(raw: string | undefined | null, maxLength = 2048): string | null {
  if (typeof raw !== "string" || raw.trim() === "") {
    return null;
  }

  try {
    const url = new URL(decodeHtmlEntities(raw.trim(), 2));

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }

    const result = url.toString();
    return result.length <= maxLength ? result : null;
  } catch {
    return null;
  }
}

export function isImageUrl(raw: string | undefined | null): boolean {
  if (!raw) {
    return false;
  }

  try {
    const url = new URL(raw);
    const extension = url.pathname.split(".").pop()?.toLowerCase() ?? "";
    return IMAGE_EXTENSIONS.has(extension);
  } catch {
    return false;
  }
}

export function extractFirstImageUrl(html: string): string | undefined {
  if (!html) {
    return undefined;
  }

  const decodedHtml = decodeHtmlEntities(html, 2);

  for (const match of decodedHtml.matchAll(/<img\b[^>]*>/gi)) {
    const tag = match[0];
    const sourceMatch = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    const rawSource = sourceMatch?.[1] ?? sourceMatch?.[2] ?? sourceMatch?.[3];

    if (!rawSource) {
      continue;
    }

    const normalized = normalizeHttpUrl(rawSource, 2048);

    if (normalized) {
      return normalized;
    }
  }

  return undefined;
}

export function parsePublishedDate(value: string): Date | null {
  const trimmed = value.trim();

  if (!trimmed) {
    return null;
  }

  const date = new Date(trimmed);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function resolvePublishedAt(value: string, now: Date): Date {
  return parsePublishedDate(value) ?? now;
}

export function isWithinMaxAge(publishedAt: Date, now: Date, maxAgeHours: number): boolean {
  return now.getTime() - publishedAt.getTime() <= maxAgeHours * 3_600_000;
}

export function publisherNameFromUrl(raw: string): string {
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const match = PUBLISHER_ENTRIES.find(
      ([domain]) => host === domain || host.endsWith(`.${domain}`),
    );
    return normalizeSourceName(match ? match[1] : host);
  } catch {
    return "";
  }
}
