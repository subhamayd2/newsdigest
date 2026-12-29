const DISALLOWED_NEXT_PATHS = ["/login", "/signup", "/forgot-password", "/reset-password"];

/**
 * Only allow same-origin relative paths as post-auth destinations.
 * Rejects protocol-relative URLs, control characters, and auth routes
 * themselves (which could create redirect loops).
 */
export function safeNextPath(value: string | null | undefined, fallback = "/"): string {
  if (!value) {
    return fallback;
  }

  const candidate = value.trim();

  if (
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(candidate)
  ) {
    return fallback;
  }

  try {
    const base = "http://newsdigest.local";
    const url = new URL(candidate, base);

    if (url.origin !== base) {
      return fallback;
    }

    if (
      DISALLOWED_NEXT_PATHS.some(
        (path) => url.pathname === path || url.pathname.startsWith(`${path}/`),
      )
    ) {
      return fallback;
    }

    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
