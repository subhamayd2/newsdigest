"use client";

import { MapPin } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { buttonVariants } from "@/components/ui/button";
import { updateLocalRegion } from "@/lib/preferences/actions";
import {
  DEFAULT_LOCAL_REGION,
  getLocalRegionLabel,
  resolveLocalRegion,
} from "@/lib/preferences/regions";
import { cn } from "@/lib/utils";

type PlaceSuggestion = {
  region: string;
  label: string;
};

type GeocodingResult = {
  name?: unknown;
  admin1?: unknown;
  country_code?: unknown;
};

type ReverseGeocodeResponse = {
  countryCode?: string;
  city?: string;
  locality?: string;
  principalSubdivision?: string;
};

type Status = { tone: "status" | "error"; text: string };

const fieldClassName =
  "h-11 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none transition-[border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60";

export function LocalRegionSetting({
  initialRegion,
  initialLabel,
}: {
  initialRegion: string | null;
  initialLabel: string | null;
}) {
  const router = useRouter();
  const [selectedRegion, setSelectedRegion] = useState(initialRegion ?? DEFAULT_LOCAL_REGION);
  const [selectedLabel, setSelectedLabel] = useState(
    () => initialLabel ?? getLocalRegionLabel(initialRegion),
  );
  const [query, setQuery] = useState(selectedLabel);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const trimmed = query.trim();

    if (trimmed.length < 2 || trimmed === selectedLabel) {
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setIsSearching(true);

      try {
        const response = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=8&language=en&format=json`,
          { signal: controller.signal },
        );

        if (!response.ok) {
          throw new Error("Geocoding failed");
        }

        const data = (await response.json()) as { results?: GeocodingResult[] };
        const seen = new Set<string>();
        const next: PlaceSuggestion[] = [];

        for (const item of data.results ?? []) {
          if (item.country_code !== "IN" || typeof item.name !== "string") {
            continue;
          }

          const resolved = resolveLocalRegion(
            item.name,
            typeof item.admin1 === "string" ? item.admin1 : null,
          );

          if (!resolved || seen.has(resolved.region)) {
            continue;
          }

          seen.add(resolved.region);
          next.push(resolved);
        }

        if (!controller.signal.aborted) {
          setSuggestions(next);
        }
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setSuggestions([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, 250);

    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [query, selectedLabel]);

  function saveRegion(region: string, label: string) {
    const previousRegion = selectedRegion;
    const previousLabel = selectedLabel;

    setSelectedRegion(region);
    setSelectedLabel(label);
    setQuery(label);
    setSuggestions([]);
    setStatus(null);

    startTransition(async () => {
      try {
        const result = await updateLocalRegion({ region, label });

        if (!result.ok) {
          setSelectedRegion(previousRegion);
          setSelectedLabel(previousLabel);
          setQuery(previousLabel);
          setStatus({ tone: "error", text: result.error });
          return;
        }

        setStatus({ tone: "status", text: "Saved" });
        router.refresh();
      } catch {
        setSelectedRegion(previousRegion);
        setSelectedLabel(previousLabel);
        setQuery(previousLabel);
        setStatus({ tone: "error", text: "We couldn't save your region. Try again." });
      }
    });
  }

  function handleUseLocation() {
    setStatus(null);

    if (!("geolocation" in navigator)) {
      setStatus({
        tone: "error",
        text: "Location isn't available in this browser. Search for your city instead.",
      });
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const { latitude, longitude } = position.coords;
          const response = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`,
          );

          if (!response.ok) {
            throw new Error("Reverse geocoding failed");
          }

          const data = (await response.json()) as ReverseGeocodeResponse;

          if (data.countryCode !== "IN") {
            setStatus({ tone: "error", text: "Local News currently covers Indian cities." });
            return;
          }

          const city = (data.city || data.locality || data.principalSubdivision || "").trim();
          const resolved = resolveLocalRegion(city, data.principalSubdivision);

          if (!resolved) {
            setStatus({ tone: "error", text: "Couldn't match your city. Search for it instead." });
            return;
          }

          saveRegion(resolved.region, resolved.label);
        } catch {
          setStatus({ tone: "error", text: "Couldn't detect your city. Search for it instead." });
        } finally {
          setIsLocating(false);
        }
      },
      (error) => {
        setIsLocating(false);
        setStatus({
          tone: "error",
          text:
            error.code === error.PERMISSION_DENIED
              ? "Location permission was denied. Search for your city instead."
              : "Couldn't detect your city. Search for it instead.",
        });
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 },
    );
  }

  const busy = isPending || isLocating;

  return (
    <div className="mt-8">
      <label htmlFor="local-region-search" className="text-sm font-medium text-foreground">
        Local News region
      </label>
      <p
        id="local-region-hint"
        className="mt-1.5 max-w-[36ch] text-sm leading-relaxed text-muted-foreground"
      >
        Use your location or search for your city. Local News stories in For you come from this
        place.
      </p>

      <div className="relative mt-3 max-w-xs">
        <input
          id="local-region-search"
          type="text"
          role="combobox"
          aria-expanded={suggestions.length > 0}
          aria-controls="local-region-suggestions"
          aria-autocomplete="list"
          aria-describedby="local-region-hint"
          autoComplete="off"
          placeholder="Search city"
          value={query}
          disabled={busy}
          onChange={(event) => {
            const value = event.target.value;
            setQuery(value);
            setStatus(null);

            if (value.trim().length < 2) {
              setSuggestions([]);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && suggestions.length > 0) {
              event.preventDefault();
              saveRegion(suggestions[0].region, suggestions[0].label);
            } else if (event.key === "Escape") {
              setSuggestions([]);
            }
          }}
          className={fieldClassName}
        />

        {suggestions.length > 0 ? (
          <ul
            id="local-region-suggestions"
            role="listbox"
            className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-border bg-popover p-1"
          >
            {suggestions.map((suggestion) => (
              <li
                key={suggestion.region}
                role="option"
                aria-selected={suggestion.region === selectedRegion}
              >
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => saveRegion(suggestion.region, suggestion.label)}
                  className="w-full rounded-md px-2.5 py-2 text-left text-sm text-foreground transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none hover:bg-accent focus-visible:bg-accent"
                >
                  {suggestion.label}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {isSearching ? <p className="mt-2 text-xs text-muted-foreground">Searching…</p> : null}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleUseLocation}
          disabled={busy}
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "h-9 rounded-lg px-3.5",
          )}
        >
          <MapPin aria-hidden="true" />
          {isLocating ? "Locating…" : "Use my location"}
        </button>
        <button
          type="button"
          onClick={() => saveRegion(DEFAULT_LOCAL_REGION, "All India")}
          disabled={busy}
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "h-9 rounded-lg px-3")}
        >
          All India
        </button>
      </div>

      <p
        role={status?.tone === "error" ? "alert" : "status"}
        className={cn(
          "mt-2 text-xs",
          status?.tone === "error" ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {busy ? "Saving…" : (status?.text ?? `Showing Local News for ${selectedLabel}`)}
      </p>
    </div>
  );
}
