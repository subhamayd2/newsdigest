import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";

import { AppHeader } from "@/components/layout/app-header";
import { SavedStoriesList } from "@/components/saved/saved-stories-list";
import { buttonVariants } from "@/components/ui/button";
import { getSavedStoriesForUser } from "@/lib/bookmarks/queries";
import { requireOnboardedUser } from "@/lib/preferences/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Saved stories",
};

export const instant = false;

export default async function SavedPage() {
  await connection();
  const { user } = await requireOnboardedUser("/saved");
  const savedStories = await getSavedStoriesForUser(user.$id);

  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-background text-foreground">
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-8">
        <AppHeader />

        <div className="py-8 sm:py-10">
          <Link
            href="/"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "h-9 rounded-lg px-3.5",
            )}
          >
            <ArrowLeft aria-hidden="true" />
            Back to feed
          </Link>

          <p className="mt-6 text-sm font-medium text-muted-foreground">Your reading list</p>
          <h1 className="mt-3 font-display text-4xl leading-[1.05] font-medium text-balance sm:text-5xl sm:tracking-[-0.02em]">
            Saved stories
          </h1>
          <p className="mt-4 max-w-[44ch] text-base leading-relaxed text-muted-foreground">
            Stories you save from the feed, kept here for whenever you have a minute.
          </p>

          <SavedStoriesList initialStories={savedStories} />
        </div>
      </div>
    </main>
  );
}
