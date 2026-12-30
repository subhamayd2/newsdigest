"use client";

import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition, type FormEvent } from "react";

import { AuthAlert } from "@/components/auth/auth-alert";
import {
  CustomInterestsEditor,
  type InterestOption,
} from "@/components/topics/custom-interests-editor";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { savePreferences } from "@/lib/preferences/actions";
import {
  countSelectedTopics,
  createSelectionState,
  serializeSelection,
  type CatalogTopic,
  type SelectionState,
} from "@/lib/preferences/selection";
import { cn } from "@/lib/utils";

export function TopicPicker({
  topics,
  initialTopicIds,
  initialSubtopicIds,
  submitLabel,
  maxTopics,
  availableInterests = [],
  initialCustomInterestSlugs = [],
}: {
  topics: readonly CatalogTopic[];
  initialTopicIds: readonly string[];
  initialSubtopicIds: readonly string[];
  submitLabel: string;
  /** Optional cap on distinct parent topics; omitted in Settings so readers can follow more. */
  maxTopics?: number;
  availableInterests?: readonly InterestOption[];
  initialCustomInterestSlugs?: readonly string[];
}) {
  const router = useRouter();
  const [customInterests, setCustomInterests] = useState<InterestOption[]>(() => {
    const bySlug = new Map(availableInterests.map((interest) => [interest.slug, interest]));
    return initialCustomInterestSlugs.flatMap((slug) => {
      const interest = bySlug.get(slug);
      return interest ? [interest] : [];
    });
  });
  const [selection, setSelection] = useState<SelectionState>(() =>
    createSelectionState(topics, {
      topicIds: initialTopicIds,
      subtopicIds: initialSubtopicIds,
    }),
  );
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const initial = createSelectionState(topics, {
      topicIds: initialTopicIds,
      subtopicIds: initialSubtopicIds,
    });

    return Object.fromEntries(
      Object.entries(initial)
        .filter(([, value]) => !value.whole)
        .map(([topicId]) => [topicId, true]),
    );
  });
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const selectedCount = useMemo(() => countSelectedTopics(selection), [selection]);
  const atLimit = maxTopics !== undefined && selectedCount >= maxTopics;

  function clearError() {
    if (error) {
      setError(null);
    }
  }

  function toggleExpanded(topicId: string) {
    setExpanded((previous) => ({ ...previous, [topicId]: !previous[topicId] }));
  }

  function toggleTopic(topic: CatalogTopic) {
    clearError();
    setSelection((previous) => {
      if (previous[topic.id]) {
        const next = { ...previous };
        delete next[topic.id];
        return next;
      }

      if (maxTopics !== undefined && countSelectedTopics(previous) >= maxTopics) {
        return previous;
      }

      return {
        ...previous,
        [topic.id]: {
          whole: true,
          subtopicIds: topic.subtopics.map((subtopic) => subtopic.id),
        },
      };
    });
  }

  function toggleSubtopic(topic: CatalogTopic, subtopicId: string) {
    clearError();
    setSelection((previous) => {
      const current = previous[topic.id];
      const activeSubtopicIds = topic.subtopics.map((subtopic) => subtopic.id);

      if (!current) {
        if (maxTopics !== undefined && countSelectedTopics(previous) >= maxTopics) {
          return previous;
        }

        return {
          ...previous,
          [topic.id]: {
            whole: activeSubtopicIds.length === 1,
            subtopicIds: [subtopicId],
          },
        };
      }

      const chosen = new Set(current.whole ? activeSubtopicIds : current.subtopicIds);

      if (chosen.has(subtopicId)) {
        chosen.delete(subtopicId);
      } else {
        chosen.add(subtopicId);
      }

      if (chosen.size === 0) {
        const next = { ...previous };
        delete next[topic.id];
        return next;
      }

      const nextSubtopicIds = activeSubtopicIds.filter((id) => chosen.has(id));

      return {
        ...previous,
        [topic.id]: {
          whole: nextSubtopicIds.length === activeSubtopicIds.length,
          subtopicIds: nextSubtopicIds,
        },
      };
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (selectedCount === 0 || isPending) {
      return;
    }

    setError(null);
    const payload = {
      ...serializeSelection(topics, selection),
      customInterestSlugs: customInterests.map((interest) => interest.slug),
    };

    startTransition(async () => {
      try {
        const result = await savePreferences(payload);

        if (!result.ok) {
          setError(result.error);
          return;
        }

        router.replace("/");
        router.refresh();
      } catch {
        setError("We couldn't save your topics. Try again.");
      }
    });
  }

  const helperText =
    selectedCount === 0
      ? "Choose at least one topic."
      : atLimit
        ? "Deselect one to add another."
        : maxTopics !== undefined
          ? maxTopics === 5
            ? "You can choose up to five."
            : `You can choose up to ${maxTopics}.`
          : "Choose as many topics as you like.";

  return (
    <form onSubmit={handleSubmit} aria-label="Topic selection">
      {error ? (
        <div className="mb-4">
          <AuthAlert>{error}</AuthAlert>
        </div>
      ) : null}

      <div className="space-y-2.5">
        {topics.map((topic) => {
          const current = selection[topic.id];
          const whole = current?.whole ?? false;
          const selectedSubtopicCount = current
            ? current.whole
              ? topic.subtopics.length
              : current.subtopicIds.length
            : 0;
          const partial = selectedSubtopicCount > 0 && !whole;
          const topicDisabled = isPending || (atLimit && !current);
          const isExpanded = Boolean(expanded[topic.id]);
          const panelId = `subtopics-${topic.id}`;

          return (
            <div key={topic.id} className="rounded-2xl border border-border bg-card">
              <div className="flex items-start gap-3 p-4">
                <Checkbox
                  className="mt-1"
                  checked={whole}
                  indeterminate={partial}
                  onCheckedChange={() => toggleTopic(topic)}
                  disabled={topicDisabled}
                  aria-label={`Follow ${topic.name}`}
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[0.9375rem] leading-6 font-medium text-foreground">
                        {topic.name}
                      </p>
                      <p className="mt-1 text-[0.8125rem] leading-relaxed text-muted-foreground">
                        {topic.description}
                      </p>
                      {current ? (
                        <p className="mt-2 text-xs leading-5 text-muted-foreground">
                          {whole
                            ? "All subtopics"
                            : `${selectedSubtopicCount} of ${topic.subtopics.length} subtopics`}
                        </p>
                      ) : null}
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleExpanded(topic.id)}
                      aria-expanded={isExpanded}
                      aria-controls={panelId}
                      aria-label={`${topic.name} subtopics`}
                      className="-mt-1 -mr-2 flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-[color,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40"
                    >
                      <ChevronDown
                        aria-hidden="true"
                        className={cn(
                          "size-4 transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]",
                          isExpanded && "rotate-180",
                        )}
                      />
                    </button>
                  </div>

                  <fieldset
                    id={panelId}
                    hidden={!isExpanded}
                    className="mt-3 border-t border-border pt-3"
                  >
                    <legend className="sr-only">{topic.name} subtopics</legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {topic.subtopics.map((subtopic) => {
                        const checked = current
                          ? current.whole || current.subtopicIds.includes(subtopic.id)
                          : false;

                        return (
                          <div
                            key={subtopic.id}
                            className="flex items-start gap-2.5 rounded-lg px-1 py-1.5"
                          >
                            <Checkbox
                              className="mt-0.5"
                              checked={checked}
                              onCheckedChange={() => toggleSubtopic(topic, subtopic.id)}
                              disabled={topicDisabled}
                              aria-label={`${topic.name}: ${subtopic.name}`}
                            />
                            <div className="min-w-0">
                              <p className="text-[0.8125rem] leading-5 font-medium text-foreground">
                                {subtopic.name}
                              </p>
                              <p className="text-xs leading-relaxed text-muted-foreground">
                                {subtopic.description}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </fieldset>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <CustomInterestsEditor
        availableInterests={availableInterests}
        selected={customInterests}
        onChange={setCustomInterests}
      />

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-8 lg:px-12">
          <div className="min-w-0">
            <p aria-live="polite" className="text-sm font-medium text-foreground">
              {maxTopics !== undefined
                ? `${selectedCount} of ${maxTopics} selected`
                : `${selectedCount} selected`}
            </p>
            <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{helperText}</p>
          </div>

          <Button
            type="submit"
            size="lg"
            className="h-11 shrink-0 rounded-lg px-5"
            disabled={selectedCount === 0 || isPending}
          >
            {isPending ? "Saving…" : submitLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}
