export const DEFAULT_LOCAL_REGION = "india";

export const LOCAL_REGIONS = [
  { id: "india", label: "All India" },
  { id: "bengaluru", label: "Bengaluru" },
  { id: "delhi", label: "Delhi NCR" },
  { id: "mumbai", label: "Mumbai" },
  { id: "chennai", label: "Chennai" },
  { id: "kolkata", label: "Kolkata" },
  { id: "hyderabad", label: "Hyderabad" },
  { id: "pune", label: "Pune" },
  { id: "ahmedabad", label: "Ahmedabad" },
] as const;

export type LocalRegionId = (typeof LOCAL_REGIONS)[number]["id"];

const REGION_IDS = new Set<string>(LOCAL_REGIONS.map((region) => region.id));

const REGION_ALIASES: Record<string, LocalRegionId> = {
  bangalore: "bengaluru",
  bombay: "mumbai",
  madras: "chennai",
  calcutta: "kolkata",
  "new-delhi": "delhi",
  "delhi-ncr": "delhi",
  gurgaon: "delhi",
  gurugram: "delhi",
  noida: "delhi",
  ghaziabad: "delhi",
  faridabad: "delhi",
};

const REGION_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,39}$/;

export function isLocalRegion(value: unknown): value is LocalRegionId {
  return typeof value === "string" && REGION_IDS.has(value);
}

export function isLocalRegionSlug(value: unknown): value is string {
  return typeof value === "string" && REGION_SLUG_PATTERN.test(value);
}

export function normalizeLocalRegion(value: unknown): LocalRegionId {
  return isLocalRegion(value) ? value : DEFAULT_LOCAL_REGION;
}

export function getLocalRegionLabel(value: unknown): string {
  const id = normalizeLocalRegion(value);
  return LOCAL_REGIONS.find((region) => region.id === id)?.label ?? "All India";
}

function slugifyRegionPart(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export type ResolvedLocalRegion = {
  region: string;
  label: string;
};

/**
 * Turns a geocoded city (and optional state) into the stored region slug and
 * display label. Known curated cities map to their canonical slug; any other
 * Indian city gets a city-state slug and a label used for its Google News feed.
 */
export function resolveLocalRegion(
  cityName: string,
  admin1?: string | null,
): ResolvedLocalRegion | null {
  const city = cityName.trim();

  if (!city) {
    return null;
  }

  const citySlug = slugifyRegionPart(city);

  if (!citySlug) {
    return null;
  }

  const aliasId = REGION_ALIASES[citySlug] ?? (isLocalRegion(citySlug) ? citySlug : undefined);

  if (aliasId) {
    const known = LOCAL_REGIONS.find((region) => region.id === aliasId);
    return { region: aliasId, label: known?.label ?? city.slice(0, 120) };
  }

  const state = admin1?.trim() ?? "";
  const stateSlug = state ? slugifyRegionPart(state) : "";
  const combined = stateSlug ? `${citySlug}-${stateSlug}` : citySlug;
  const region = combined.slice(0, 40).replace(/-+$/g, "");

  if (!isLocalRegionSlug(region)) {
    return null;
  }

  const label = (state ? `${city}, ${state}` : city).slice(0, 120);
  return { region, label };
}
