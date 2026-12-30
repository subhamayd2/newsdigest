import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";

import { AppHeader } from "@/components/layout/app-header";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { LocalRegionSetting } from "@/components/settings/local-region-setting";
import { TopicPicker } from "@/components/topics/topic-picker";
import { buttonVariants } from "@/components/ui/button";
import { getActiveInterests } from "@/lib/interests/queries";
import { requireOnboardedUser } from "@/lib/preferences/server";
import { getTaxonomy } from "@/lib/taxonomy/queries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Settings",
};

export const instant = false;

export default async function SettingsPage() {
  await connection();
  const [{ user, preferences }, topics, availableInterests] = await Promise.all([
    requireOnboardedUser("/settings"),
    getTaxonomy(),
    getActiveInterests(),
  ]);

  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-background text-foreground">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-32 sm:px-8 lg:px-12">
        <AppHeader />

        <div className="grid gap-10 py-8 lg:grid-cols-[minmax(0,0.72fr)_minmax(0,1.28fr)] lg:gap-14 lg:py-12">
          <div className="lg:sticky lg:top-10 lg:self-start">
            <Link
              href="/"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "mb-6 h-9 rounded-lg px-3.5",
              )}
            >
              <ArrowLeft aria-hidden="true" />
              Back to feed
            </Link>
            <p className="text-sm font-medium text-muted-foreground">Your daily edition</p>
            <h1 className="mt-4 font-display text-4xl leading-[1.05] font-medium text-balance sm:text-5xl sm:tracking-[-0.02em]">
              Your topics
            </h1>
            <p className="mt-5 max-w-[36ch] text-base leading-relaxed text-muted-foreground">
              Choose the desks in your daily edition. Open a topic to follow only the subtopics you
              want.
            </p>
            <LocalRegionSetting
              initialRegion={preferences.localRegion}
              initialLabel={preferences.localRegionLabel}
            />
          </div>

          <TopicPicker
            topics={topics}
            initialTopicIds={preferences.topicIds}
            initialSubtopicIds={preferences.subtopicIds}
            submitLabel="Save changes"
            availableInterests={availableInterests}
            initialCustomInterestSlugs={preferences.customInterestSlugs}
          />
        </div>

        <section
          aria-label="Account"
          className="flex flex-col gap-5 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0">
            <h2 className="text-sm font-medium text-foreground">Account</h2>
            <p className="mt-2 text-sm leading-relaxed break-words text-muted-foreground">
              {user.name ? `${user.name} · ${user.email}` : user.email}
            </p>
          </div>
          <SignOutButton />
        </section>
      </div>
    </main>
  );
}
