"use client";

import { X } from "lucide-react";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { createOrGetInterest } from "@/lib/interests/actions";
import { MAX_CUSTOM_INTERESTS } from "@/lib/interests/validation";
import { cn } from "@/lib/utils";

export type InterestOption = {
  slug: string;
  label: string;
};

export function CustomInterestsEditor({
  availableInterests,
  selected,
  onChange,
}: {
  availableInterests: readonly InterestOption[];
  selected: readonly InterestOption[];
  onChange: (next: InterestOption[]) => void;
}) {
  const [known, setKnown] = useState<InterestOption[]>(() => [...availableInterests]);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const atLimit = selected.length >= MAX_CUSTOM_INTERESTS;
  const selectedSlugs = new Set(selected.map((interest) => interest.slug));
  const query = input.trim().toLowerCase();
  const suggestions =
    query.length >= 2 && !atLimit
      ? known
          .filter(
            (interest) =>
              !selectedSlugs.has(interest.slug) &&
              (interest.label.toLowerCase().includes(query) ||
                interest.slug.includes(query.replace(/\s+/g, "-"))),
          )
          .slice(0, 5)
      : [];

  function addInterest(label: string) {
    const trimmed = label.trim();

    if (!trimmed || isPending) {
      return;
    }

    if (atLimit) {
      setError(`Choose up to ${MAX_CUSTOM_INTERESTS} personal interests.`);
      return;
    }

    setError(null);
    startTransition(async () => {
      try {
        const result = await createOrGetInterest(trimmed);

        if (!result.ok) {
          setError(result.error);
          return;
        }

        if (selectedSlugs.has(result.interest.slug)) {
          setError("You're already following that interest.");
          setInput("");
          return;
        }

        setKnown((current) =>
          current.some((interest) => interest.slug === result.interest.slug)
            ? current
            : [...current, result.interest],
        );
        onChange([...selected, result.interest]);
        setInput("");
      } catch {
        setError("We couldn't add that interest. Try again.");
      }
    });
  }

  return (
    <section className="mt-8 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[0.9375rem] leading-6 font-medium text-foreground">
            Your own interests
          </h2>
          <p className="mt-1 max-w-[46ch] text-[0.8125rem] leading-relaxed text-muted-foreground">
            Add anything you want to follow. These are extra and don&apos;t count toward your 1–5
            desks.
          </p>
        </div>
        <span className="shrink-0 text-xs font-medium text-muted-foreground">
          {selected.length} of {MAX_CUSTOM_INTERESTS}
        </span>
      </div>

      {selected.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-2">
          {selected.map((interest) => (
            <li key={interest.slug}>
              <span className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-muted pr-1 pl-2.5 text-xs font-medium text-foreground">
                {interest.label}
                <button
                  type="button"
                  aria-label={`Remove ${interest.label}`}
                  disabled={isPending}
                  onClick={() => onChange(selected.filter((item) => item.slug !== interest.slug))}
                  className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <X aria-hidden="true" className="size-3.5" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <label htmlFor="custom-interest-input" className="sr-only">
          Add your own interest
        </label>
        <input
          id="custom-interest-input"
          type="text"
          autoComplete="off"
          maxLength={60}
          placeholder="e.g. Formula 1, Kolkata Metro"
          value={input}
          disabled={isPending || atLimit}
          onChange={(event) => {
            setInput(event.target.value);
            if (error) {
              setError(null);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              addInterest(input);
            }
          }}
          aria-describedby="custom-interest-help"
          className="h-11 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none transition-[border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
        />
        <Button
          type="button"
          variant="outline"
          className="h-11 rounded-lg px-4"
          disabled={isPending || input.trim().length < 2 || atLimit}
          onClick={() => addInterest(input)}
        >
          {isPending ? "Adding…" : "Add interest"}
        </Button>
      </div>
      <p id="custom-interest-help" className="mt-2 text-xs leading-relaxed text-muted-foreground">
        {atLimit
          ? "Remove one to add another."
          : "Letters, numbers, and simple punctuation. Up to 5 personal interests."}
      </p>

      {suggestions.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Interest suggestions">
          {suggestions.map((suggestion) => (
            <li key={suggestion.slug}>
              <button
                type="button"
                onClick={() => addInterest(suggestion.label)}
                disabled={isPending}
                className={cn(
                  "h-8 rounded-lg border border-border px-2.5 text-xs font-medium text-muted-foreground",
                  "transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50",
                )}
              >
                {suggestion.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {error ? (
        <p role="alert" className="mt-2 text-xs leading-relaxed text-destructive">
          {error}
        </p>
      ) : null}
    </section>
  );
}
