import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { DigestPreviewCard } from "@/components/digest/digest-preview-card";
import { AppHeader } from "@/components/layout/app-header";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ComingSoonPage({
  label,
  title,
  description,
}: {
  label: string;
  title: string;
  description: string;
}) {
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-background text-foreground">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8 lg:px-12">
        <AppHeader />

        <section className="grid flex-1 items-center gap-12 py-10 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-16 lg:py-16">
          <div className="max-w-xl">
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
            <p className="text-sm font-medium text-muted-foreground">{label}</p>
            <h1 className="mt-4 font-display text-4xl leading-[1.05] font-medium text-balance sm:text-5xl sm:tracking-[-0.02em]">
              {title}
            </h1>
            <p className="mt-5 max-w-[40ch] text-base leading-relaxed text-muted-foreground">
              {description}
            </p>
          </div>

          <div className="flex w-full justify-center lg:justify-end">
            <DigestPreviewCard className="max-w-md" />
          </div>
        </section>

        <footer className="flex items-center justify-between gap-4 border-t border-border pt-4 pb-2 text-sm text-muted-foreground">
          <span>News Digest</span>
          <span>Daily edition</span>
        </footer>
      </div>
    </main>
  );
}
