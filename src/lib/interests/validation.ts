export const MAX_CUSTOM_INTERESTS = 5;
export const GLOBAL_ACTIVE_INTEREST_CAP = 50;

export const INTEREST_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,59}$/;

const INTEREST_LABEL_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} &+.'/-]{1,59}$/u;
const URL_PATTERN = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|net|org|io|in|co|app|dev)\b)/i;

const BLOCKED_TERMS = new Set([
  "porn",
  "pornography",
  "xxx",
  "escort",
  "nudity",
  "cocaine",
  "heroin",
  "fentanyl",
  "methamphetamine",
]);

export type InterestValidationResult =
  { ok: true; label: string; slug: string } | { ok: false; error: string };

export function slugifyInterestLabel(label: string): string {
  return label
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

export function validateInterestLabel(raw: unknown): InterestValidationResult {
  if (typeof raw !== "string") {
    return { ok: false, error: "Enter an interest name." };
  }

  const label = raw.trim().replace(/\s+/g, " ");

  if (label.length < 2 || label.length > 60) {
    return { ok: false, error: "Enter an interest between 2 and 60 characters." };
  }

  if (URL_PATTERN.test(label)) {
    return { ok: false, error: "Add a topic or interest, not a link." };
  }

  if (!INTEREST_LABEL_PATTERN.test(label)) {
    return {
      ok: false,
      error: "Use letters, numbers, spaces, and simple punctuation (& + . ' - /).",
    };
  }

  const words = label
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

  if (words.some((word) => BLOCKED_TERMS.has(word))) {
    return { ok: false, error: "That interest isn't allowed." };
  }

  const slug = slugifyInterestLabel(label);

  if (!INTEREST_SLUG_PATTERN.test(slug)) {
    return { ok: false, error: "Enter a more descriptive interest name." };
  }

  return { ok: true, label, slug };
}

export type NormalizedInterestSlugs = { ok: true; slugs: string[] } | { ok: false; error: string };

export function normalizeInterestSlugList(input: unknown): NormalizedInterestSlugs {
  if (!Array.isArray(input)) {
    return { ok: false, error: "Invalid interests selection." };
  }

  const seen = new Set<string>();
  const slugs: string[] = [];

  for (const value of input) {
    if (typeof value !== "string") {
      return { ok: false, error: "Invalid interests selection." };
    }

    const slug = value.trim();

    if (!INTEREST_SLUG_PATTERN.test(slug)) {
      return { ok: false, error: "Invalid interests selection." };
    }

    if (!seen.has(slug)) {
      seen.add(slug);
      slugs.push(slug);
    }
  }

  if (slugs.length > MAX_CUSTOM_INTERESTS) {
    return { ok: false, error: `Choose up to ${MAX_CUSTOM_INTERESTS} personal interests.` };
  }

  return { ok: true, slugs };
}
