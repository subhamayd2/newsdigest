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

/**
 * Follows Google News article links. Google increasingly serves the article
 * through an HTML interstitial instead of a server-side redirect; in that case
 * this returns the original Google link and the caller keeps it as a fallback.
 */
export async function resolveGoogleNewsUrl(
  rawUrl: string,
  options: Omit<FetchTextOptions, "fetchImpl"> & { fetchImpl?: FetchLike },
): Promise<string> {
  if (!isHttpUrl(rawUrl) || !isGoogleNewsHost(new URL(rawUrl).hostname)) {
    return rawUrl;
  }

  const fetchImpl = options.fetchImpl ?? fetch;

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

    if (response.body) {
      try {
        await response.body.cancel();
      } catch {
        // Best-effort cleanup; do not discard the resolved URL for this.
      }
    }

    if (response.ok && finalUrl && isHttpUrl(finalUrl)) {
      const final = new URL(finalUrl);

      if (!isGoogleOwnedHost(final.hostname)) {
        return final.toString();
      }

      const target = googleRedirectTarget(finalUrl);

      if (target) {
        return new URL(target).toString();
      }
    }
  } catch {
    // Resolution is optional; the caller keeps the Google link.
  }

  return rawUrl;
}
