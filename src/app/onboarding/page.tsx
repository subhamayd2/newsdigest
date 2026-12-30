import type { Metadata } from "next";

import { AppHeader } from "@/components/layout/app-header";
import { TopicPicker } from "@/components/topics/topic-picker";
import { getActiveInterests } from "@/lib/interests/queries";
import { ONBOARDING_MAX_TOPICS } from "@/lib/preferences/selection";
import { requireOnboardingFlow } from "@/lib/preferences/server";
import { getTaxonomy } from "@/lib/taxonomy/queries";

export const metadata: Metadata = {
  title: "Choose your topics",
};

export const instant = false;

export default async function OnboardingPage() {
  const { preferences } = await requireOnboardingFlow();
  const [topics, availableInterests] = await Promise.all([getTaxonomy(), getActiveInterests()]);

  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-background text-foreground">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-32 sm:px-8 lg:px-12">
        <AppHeader />

        <div className="grid gap-10 py-8 lg:grid-cols-[minmax(0,0.72fr)_minmax(0,1.28fr)] lg:gap-14 lg:py-12">
          <div className="lg:sticky lg:top-10 lg:self-start">
            <p className="text-sm font-medium text-muted-foreground">Your daily edition</p>
            <h1 className="mt-4 font-display text-4xl leading-[1.05] font-medium text-balance sm:text-5xl sm:tracking-[-0.02em]">
              Choose your topics
            </h1>
            <p className="mt-5 max-w-[36ch] text-base leading-relaxed text-muted-foreground">
              Pick up to five of the fifteen desks. Open a topic to follow only the subtopics you
              want.
            </p>
            <p className="mt-3 max-w-[36ch] text-sm leading-relaxed text-muted-foreground">
              You can change this later in Settings.
            </p>
          </div>

          <TopicPicker
            topics={topics}
            initialTopicIds={preferences?.topicIds ?? []}
            initialSubtopicIds={preferences?.subtopicIds ?? []}
            submitLabel="Continue"
            maxTopics={ONBOARDING_MAX_TOPICS}
            availableInterests={availableInterests}
            initialCustomInterestSlugs={preferences?.customInterestSlugs ?? []}
          />
        </div>
      </div>
    </main>
  );
}
