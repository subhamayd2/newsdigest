import type { FetchLike } from "./types.js";

export type FetchTextOptions = {
  fetchImpl?: FetchLike;
  timeoutMs: number;
  userAgent: string;
};

function describeFetchError(error: unknown): string {
  if (error instanceof Error) {
    return error.name === "TimeoutError" ? "request timed out" : error.message;
  }

  return String(error);
}

export async function fetchSourceDocument(url: string, options: FetchTextOptions): Promise<string> {
  const fetchImpl = options.fetchImpl ?? fetch;

  let response: Response;

  try {
    response = await fetchImpl(url, {
      method: "GET",
      redirect: "follow",
      headers: {
        "user-agent": options.userAgent,
        accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
      },
      signal: AbortSignal.timeout(options.timeoutMs),
    });
  } catch (error) {
    throw new Error(`Feed request failed: ${describeFetchError(error)}`);
  }

  if (!response.ok) {
    try {
      await response.body?.cancel();
    } catch {
      // The status is the useful part; a cancelled body is best-effort cleanup.
    }

    throw new Error(`Feed request failed with HTTP ${response.status}`);
  }

  return response.text();
}

function isHttpUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function isGoogleNewsHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === "news.google.com" || host.endsWith(".news.google.com");
}

function isGoogleOwnedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === "google.com" || host.endsWith(".google.com") || /(^|\.)google\.[a-z.]+$/.test(host)
  );
}

function googleRedirectTarget(raw: string): string | null {
  try {
    const url = new URL(raw);

    if (!isGoogleOwnedHost(url.hostname)) {
      return null;
    }

    for (const key of ["q", "url"]) {
      const target = url.searchParams.get(key);

      if (target && isHttpUrl(target) && !isGoogleOwnedHost(new URL(target).hostname)) {
        return target;
      }
    }
  } catch {
    // Ignore malformed redirect targets.
  }

  return null;
}

const GOOGLE_BATCHEXECUTE_URL = "https://news.google.com/_/DotsSplashUi/data/batchexecute";

function googleNewsArticleId(rawUrl: string): string | null {
  try {
    const match = /\/articles\/([^/?#]+)/.exec(new URL(rawUrl).pathname);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

type GoogleArticleSignals = {
  id: string | null;
  ts: string;
  sg: string;
};

function extractGoogleArticleSignals(html: string): GoogleArticleSignals | null {
  const sg = /data-n-a-sg="([^"]+)"/.exec(html)?.[1];
  const ts = /data-n-a-ts="([^"]+)"/.exec(html)?.[1];

  if (!sg || !ts) {
    return null;
  }

  const id = /data-n-a-id="([^"]+)"/.exec(html)?.[1] ?? null;
  return { id, ts, sg };
}

function parseBatchexecuteTarget(text: string): string | null {
  const body = text.replace(/^\)\]\}'\s*/, "");

  for (const line of body.split("\n")) {
    const trimmed = line.trim();

    if (!trimmed.startsWith("[") || !trimmed.includes("wrb.fr")) {
      continue;
    }

    try {
      const parsed: unknown = JSON.parse(trimmed);

      if (!Array.isArray(parsed)) {
        continue;
      }

      for (const entry of parsed) {
        if (!Array.isArray(entry) || entry[0] !== "wrb.fr" || typeof entry[2] !== "string") {
          continue;
        }

        const inner: unknown = JSON.parse(entry[2]);

        if (Array.isArray(inner) && inner[0] === "garturlres" && typeof inner[1] === "string") {
          return inner[1];
        }
      }
    } catch {
      // Try the next line.
    }
  }

  return null;
}

async function decodeGoogleNewsArticleUrl(
  rawUrl: string,
  html: string,
  options: Omit<FetchTextOptions, "fetchImpl"> & { fetchImpl?: FetchLike },
  fetchImpl: FetchLike,
): Promise<string | null> {
  const signals = extractGoogleArticleSignals(html);
  const articleId = signals?.id ?? googleNewsArticleId(rawUrl);

  if (!signals || !articleId) {
    return null;
  }

  const request = [
    [
      [
        "Fbv4je",
        JSON.stringify([
          "garturlreq",
          [
            [
              "X",
              "X",
              ["X", "X"],
              null,
              null,
              1,
              1,
              "US:en",
              null,
              1,
              null,
              null,
              null,
              null,
              null,
              0,
              1,
            ],
            "X",
            "X",
            1,
            [1, 1, 1],
            1,
            1,
            null,
            0,
            0,
            null,
            0,
          ],
          articleId,
          Number(signals.ts),
          signals.sg,
        ]),
      ],
    ],
  ];

  const response = await fetchImpl(GOOGLE_BATCHEXECUTE_URL, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
      "user-agent": options.userAgent,
    },
    body: new URLSearchParams({ "f.req": JSON.stringify(request) }).toString(),
    signal: AbortSignal.timeout(options.timeoutMs),
  });

  if (!response.ok) {
    try {
      await response.body?.cancel();
    } catch {
      // Best-effort cleanup.
    }

    return null;
  }

  const target = parseBatchexecuteTarget(await response.text());

  if (!target || !isHttpUrl(target)) {
    return null;
  }

  return isGoogleOwnedHost(new URL(target).hostname) ? null : new URL(target).toString();
}

/**
 * Resolves Google News article links to the publisher URL. Google usually serves
 * an HTML interstitial instead of a redirect; its `data-n-a-*` signals are
 * exchanged through the batchexecute endpoint for the original article URL.
 * Returns the original Google link when resolution fails.
 */
export async function resolveGoogleNewsUrl(
  rawUrl: string,
  options: Omit<FetchTextOptions, "fetchImpl"> & { fetchImpl?: FetchLike },
): Promise<string> {
  if (!isHttpUrl(rawUrl) || !isGoogleNewsHost(new URL(rawUrl).hostname)) {
    return rawUrl;
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  let html: string | null = null;

  try {
    const response = await fetchImpl(rawUrl, {
      method: "GET",
      redirect: "follow",
      headers: {
        "user-agent": options.userAgent,
        accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(options.timeoutMs),
    });

    const finalUrl = response.url;

    if (response.ok && finalUrl && isHttpUrl(finalUrl)) {
      const final = new URL(finalUrl);

      if (!isGoogleOwnedHost(final.hostname)) {
        await response.body?.cancel().catch(() => {});
        return final.toString();
      }

      const target = googleRedirectTarget(finalUrl);

      if (target) {
        await response.body?.cancel().catch(() => {});
        return new URL(target).toString();
      }
    }

    if (response.ok && typeof response.text === "function") {
      html = await response.text();
    } else {
      await response.body?.cancel().catch(() => {});
    }
  } catch {
    // Resolution is optional; the caller keeps the Google link.
  }

  if (html) {
    try {
      const decoded = await decodeGoogleNewsArticleUrl(rawUrl, html, options, fetchImpl);

      if (decoded) {
        return decoded;
      }
    } catch {
      // Decoding is optional; the caller keeps the Google link.
    }
  }

  return rawUrl;
}
