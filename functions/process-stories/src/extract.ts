import { createHash } from "node:crypto";

import { Readability } from "@mozilla/readability";
import { JSDOM } from "jsdom";
import robotsParser from "robots-parser";

import { StoryError } from "./errors.js";

export const MIN_CONTENT_CHARS = 300;
export const MIN_YOUTUBE_CONTENT_CHARS = 40;

const FALLBACK_BROWSER_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const ARTICLE_HEADERS = {
  accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
  "accept-language": "en-IN,en;q=0.9",
};

type RobotsRule = ReturnType<typeof robotsParser>;

export type ExtractableStory = {
  url: string;
  title?: string | null;
  rawExcerpt?: string | null;
  imageUrl?: string | null;
};

export type ExtractionResult = {
  text: string;
  contentHash: string;
  imageUrl?: string;
  source: "article" | "excerpt";
};

export type ArticleExtractorOptions = {
  fetchImpl?: typeof fetch;
  timeoutMs: number;
  userAgent: string;
  minContentChars?: number;
};

export function normalizeExtractedText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function hashText(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

function normalizeHttpUrl(raw: string | null | undefined, base?: string): string | undefined {
  if (!raw) {
    return undefined;
  }

  try {
    const url = base ? new URL(raw, base) : new URL(raw);

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return undefined;
    }

    return url.toString();
  } catch {
    return undefined;
  }
}

function extractOgImage(document: Document, baseUrl: string): string | undefined {
  const selectors = [
    'meta[property="og:image"]',
    'meta[name="og:image"]',
    'meta[name="twitter:image"]',
    'meta[property="twitter:image"]',
  ];

  for (const selector of selectors) {
    const content = document.querySelector(selector)?.getAttribute("content");
    const imageUrl = normalizeHttpUrl(content, baseUrl);

    if (imageUrl) {
      return imageUrl;
    }
  }

  return undefined;
}

export function extractReadableContent(
  html: string,
  url: string,
): { text: string; imageUrl?: string } {
  try {
    const dom = new JSDOM(html, { url });
    const document = dom.window.document;
    const imageUrl = extractOgImage(document, url);
    const article = new Readability(document).parse();

    return {
      text: normalizeExtractedText(article?.textContent ?? ""),
      ...(imageUrl ? { imageUrl } : {}),
    };
  } catch {
    return { text: "" };
  }
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
}

function isYouTubeUrl(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.replace(/^www\./i, "").toLowerCase();
    return host === "youtube.com" || host === "m.youtube.com" || host === "youtu.be";
  } catch {
    return false;
  }
}

function extractYouTubeMetadata(
  html: string,
  url: string,
): { description: string; imageUrl?: string } {
  let description = "";
  const shortDescriptionMatch = html.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/);

  if (shortDescriptionMatch) {
    try {
      const parsed: unknown = JSON.parse(`"${shortDescriptionMatch[1]}"`);

      if (typeof parsed === "string") {
        description = normalizeExtractedText(parsed);
      }
    } catch {
      // Fall back to the meta description below.
    }
  }

  let imageUrl: string | undefined;

  try {
    const dom = new JSDOM(html, { url });
    const document = dom.window.document;

    if (!description) {
      const metaDescription =
        document.querySelector('meta[name="description"]')?.getAttribute("content") ??
        document.querySelector('meta[property="og:description"]')?.getAttribute("content") ??
        "";
      description = normalizeExtractedText(metaDescription);
    }

    imageUrl = extractOgImage(document, url);
  } catch {
    // Metadata parsing is best-effort; title/excerpt fallback still applies.
  }

  return { description, ...(imageUrl ? { imageUrl } : {}) };
}

export class ArticleExtractor {
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly userAgent: string;
  private readonly minContentChars: number;
  private readonly robotsCache = new Map<string, Promise<RobotsRule | null>>();

  constructor(options: ArticleExtractorOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs;
    this.userAgent = options.userAgent;
    this.minContentChars = options.minContentChars ?? MIN_CONTENT_CHARS;
  }

  private async loadRobots(origin: string): Promise<RobotsRule | null> {
    try {
      const response = await this.fetchImpl(`${origin}/robots.txt`, {
        method: "GET",
        redirect: "follow",
        headers: { "user-agent": this.userAgent },
        signal: AbortSignal.timeout(Math.min(this.timeoutMs, 5_000)),
      });

      if (!response.ok) {
        return null;
      }

      const text = await response.text();
      return robotsParser(`${origin}/robots.txt`, text);
    } catch {
      return null;
    }
  }

  private async isAllowed(rawUrl: string): Promise<boolean> {
    try {
      const url = new URL(rawUrl);
      const origin = url.origin;
      let rules = this.robotsCache.get(origin);

      if (!rules) {
        rules = this.loadRobots(origin);
        this.robotsCache.set(origin, rules);
      }

      const parsed = await rules;

      if (!parsed) {
        return true;
      }

      const userAgentToken = this.userAgent.split("/")[0].split(/\s+/)[0] || "*";
      return parsed.isAllowed(url.toString(), userAgentToken) !== false;
    } catch {
      return true;
    }
  }

  private fallbackResult(text: string, imageUrl: string | null | undefined): ExtractionResult {
    const normalizedImage = normalizeHttpUrl(imageUrl);

    return {
      text,
      contentHash: hashText(text),
      ...(normalizedImage ? { imageUrl: normalizedImage } : {}),
      source: "excerpt",
    };
  }

  async extract(story: ExtractableStory): Promise<ExtractionResult> {
    const normalizedExcerpt = normalizeExtractedText(story.rawExcerpt ?? "");

    if (isYouTubeUrl(story.url)) {
      const title = normalizeExtractedText(story.title ?? "");
      let description = "";
      let pageImage: string | undefined;

      try {
        const response = await this.fetchImpl(story.url, {
          method: "GET",
          redirect: "follow",
          headers: { ...ARTICLE_HEADERS, "user-agent": this.userAgent },
          signal: AbortSignal.timeout(this.timeoutMs),
        });

        if (response.ok) {
          const contentType = response.headers.get("content-type") ?? "";

          if (!contentType || /html/i.test(contentType)) {
            const html = await response.text();
            const metadata = extractYouTubeMetadata(html, response.url || story.url);
            description = metadata.description;
            pageImage = metadata.imageUrl;
          } else {
            await response.body?.cancel();
          }
        } else {
          await response.body?.cancel();
        }
      } catch {
        // Fall back to the feed title/description when the page fetch fails.
      }

      const text = normalizeExtractedText(
        [title, description || normalizedExcerpt].filter(Boolean).join(". "),
      );

      if (text.length >= MIN_YOUTUBE_CONTENT_CHARS) {
        return this.fallbackResult(text, pageImage ?? story.imageUrl);
      }

      throw new StoryError("insufficient_content", { permanent: true });
    }

    const fallback =
      normalizedExcerpt.length >= this.minContentChars
        ? this.fallbackResult(normalizedExcerpt, story.imageUrl)
        : null;

    if (!normalizeHttpUrl(story.url)) {
      if (fallback) {
        return fallback;
      }

      throw new StoryError("invalid_url", { permanent: true });
    }

    const allowed = await this.isAllowed(story.url);

    if (!allowed) {
      if (fallback) {
        return fallback;
      }

      throw new StoryError("robots_disallowed", { permanent: true });
    }

    let response: Response;
    const fetchArticle = (userAgent: string) =>
      this.fetchImpl(story.url, {
        method: "GET",
        redirect: "follow",
        headers: {
          ...ARTICLE_HEADERS,
          "user-agent": userAgent,
        },
        signal: AbortSignal.timeout(this.timeoutMs),
      });

    try {
      response = await fetchArticle(this.userAgent);

      if (
        (response.status === 401 || response.status === 403) &&
        this.userAgent !== FALLBACK_BROWSER_USER_AGENT
      ) {
        try {
          await response.body?.cancel();
        } catch {
          // Best-effort cleanup before retrying with a browser-compatible agent.
        }

        response = await fetchArticle(FALLBACK_BROWSER_USER_AGENT);
      }
    } catch (error) {
      if (fallback) {
        return fallback;
      }

      throw new StoryError(isTimeout(error) ? "article_timeout" : "article_fetch_failed", {
        permanent: false,
      });
    }

    if (!response.ok) {
      try {
        await response.body?.cancel();
      } catch {
        // Best-effort cleanup; the status still decides the outcome.
      }

      if (fallback) {
        return fallback;
      }

      const permanent =
        response.status >= 400 &&
        response.status < 500 &&
        response.status !== 408 &&
        response.status !== 425 &&
        response.status !== 429;

      throw new StoryError(permanent ? "article_unavailable" : "article_fetch_failed", {
        permanent,
      });
    }

    const contentType = response.headers.get("content-type") ?? "";

    if (contentType && !/html/i.test(contentType)) {
      try {
        await response.body?.cancel();
      } catch {
        // Best-effort cleanup.
      }

      if (fallback) {
        return fallback;
      }

      throw new StoryError("insufficient_content", { permanent: true });
    }

    let html: string;

    try {
      html = await response.text();
    } catch {
      if (fallback) {
        return fallback;
      }

      throw new StoryError("article_fetch_failed", { permanent: false });
    }

    const extracted = extractReadableContent(html, response.url || story.url);

    if (extracted.text.length >= this.minContentChars) {
      const imageUrl = extracted.imageUrl ?? normalizeHttpUrl(story.imageUrl);

      return {
        text: extracted.text,
        contentHash: hashText(extracted.text),
        ...(imageUrl ? { imageUrl } : {}),
        source: "article",
      };
    }

    if (fallback) {
      return fallback;
    }

    throw new StoryError("insufficient_content", { permanent: true });
  }
}
