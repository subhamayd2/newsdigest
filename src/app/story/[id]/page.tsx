import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { AppHeader } from "@/components/layout/app-header";
import { buttonVariants } from "@/components/ui/button";
import { getAppwritePublicConfig } from "@/lib/appwrite/config";
import { getReadyStoryById } from "@/lib/stories/queries";
import { cn } from "@/lib/utils";

type StoryPageProps = {
  params: Promise<{ id: string }>;
};

export const instant = false;

function formatPublishedDate(iso: string): string {
  const timestamp = Date.parse(iso);

  if (Number.isNaN(timestamp)) {
    return "";
  }

  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(timestamp));
}

export async function generateMetadata({ params }: StoryPageProps): Promise<Metadata> {
  await connection();
  const { id } = await params;
  const story = await getReadyStoryById(id);

  if (!story) {
    return { title: "Story not found" };
  }

  const baseUrl = getAppwritePublicConfig().NEXT_PUBLIC_APP_URL.replace(/\/+$/, "");
  const url = `${baseUrl}/story/${encodeURIComponent(story.id)}`;
  const images = story.imageUrl ? [{ url: story.imageUrl, alt: story.title }] : undefined;

  return {
    title: story.title,
    description: story.summary,
    alternates: { canonical: url },
    openGraph: {
      title: story.title,
      description: story.summary,
      url,
      siteName: "News Digest",
      type: "article",
      publishedTime: story.publishedAt,
      ...(images ? { images } : {}),
    },
    twitter: {
      card: images ? "summary_large_image" : "summary",
      title: story.title,
      description: story.summary,
      ...(images ? { images: images.map((image) => image.url) } : {}),
    },
  };
}

export default async function StoryPage({ params }: StoryPageProps) {
  await connection();
  const { id } = await params;
  const story = await getReadyStoryById(id);

  if (!story) {
    notFound();
  }

  const chip = story.interestName || story.subtopicName || story.topicName;

  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-background text-foreground">
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-8">
        <AppHeader />

        <div className="mt-4">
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
        </div>

        <article className="mt-6 rounded-2xl bg-paper p-5 text-paper-foreground shadow-[0_24px_60px_-24px_rgba(0,0,0,0.8)] sm:p-8">
          {story.imageUrl ? (
            <div className="mb-5 overflow-hidden rounded-xl border border-paper-foreground/10">
              {/* Hotlinked publisher image; no optimizer proxy. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={story.imageUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="max-h-96 w-full object-cover"
              />
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-paper-foreground/60">
            {chip ? <span className="text-paper-foreground/80">{chip}</span> : null}
            {chip ? <span aria-hidden="true">·</span> : null}
            <span>{story.sourceName}</span>
            <span aria-hidden="true">·</span>
            <time dateTime={story.publishedAt}>{formatPublishedDate(story.publishedAt)}</time>
          </div>

          <h1 className="mt-3 font-display text-3xl leading-[1.15] font-medium text-balance sm:text-4xl">
            {story.title}
          </h1>

          <p className="mt-4 text-base leading-relaxed text-paper-foreground/80">{story.summary}</p>

          <ul className="mt-5 space-y-2.5 border-t border-paper-foreground/10 pt-5 text-sm leading-relaxed text-paper-foreground/85">
            {story.keyPoints.slice(0, 3).map((point) => (
              <li key={point} className="flex gap-2.5">
                <span
                  aria-hidden="true"
                  className="mt-2 size-1 shrink-0 rounded-full bg-paper-foreground/35"
                />
                <span>{point}</span>
              </li>
            ))}
          </ul>

          <div className="mt-6 flex flex-wrap items-center gap-2">
            <a
              href={story.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-paper-foreground px-4 text-sm font-medium text-paper transition-opacity duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none hover:opacity-85 focus-visible:ring-2 focus-visible:ring-paper-foreground/50"
            >
              Read original
              <span aria-hidden="true">↗</span>
            </a>
            <Link
              href="/?view=top"
              className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-paper-foreground/20 px-4 text-sm font-medium text-paper-foreground transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none hover:bg-paper-foreground/5 focus-visible:ring-2 focus-visible:ring-paper-foreground/50"
            >
              Open in feed
            </Link>
          </div>

          <p className="mt-5 text-xs text-paper-foreground/55">
            AI summary based on {story.sourceName}.
          </p>
        </article>
      </div>
    </main>
  );
}
