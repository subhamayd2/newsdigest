import Link from "next/link";
import type { ReactNode } from "react";

import { DigestPreviewCard } from "@/components/digest/digest-preview-card";
import { Brand } from "@/components/layout/brand";

export const authLinkClassName =
  "font-medium text-foreground underline decoration-foreground/25 underline-offset-4 transition-colors hover:decoration-foreground/60";

export const authButtonClassName = "h-12 w-full rounded-lg text-[0.9375rem] font-medium";

export function AuthShell({
  title,
  description,
  children,
  footer,
}: {
  title: ReactNode;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="grid min-h-dvh flex-1 bg-background text-foreground lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <aside className="hidden min-h-dvh flex-col border-r border-border bg-card p-12 lg:flex xl:p-16">
        <Link
          href="/"
          aria-label="News Digest home"
          className="w-fit rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <Brand />
        </Link>

        <div className="my-auto max-w-sm space-y-8 py-10">
          <div className="space-y-3">
            <p className="text-sm font-medium text-muted-foreground">Today&apos;s edition</p>
            <p className="font-display text-4xl leading-[1.05] font-medium text-balance xl:text-5xl xl:tracking-[-0.025em]">
              The day&apos;s news, one story at a time.
            </p>
          </div>
          <DigestPreviewCard />
        </div>
      </aside>

      <section className="flex min-h-dvh flex-col px-5 py-6 sm:px-8 lg:px-14 lg:py-10 xl:px-20">
        <header className="flex items-center justify-between">
          <Link
            href="/"
            aria-label="News Digest home"
            className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary/40 lg:hidden"
          >
            <Brand />
          </Link>
        </header>

        <div className="mx-auto flex w-full max-w-[26rem] flex-1 flex-col lg:justify-center">
          <div className="pt-10 sm:pt-12 lg:pt-0">
            <div className="mb-8 space-y-3">
              <h1 className="font-display text-4xl leading-[1.05] font-medium text-balance sm:text-5xl sm:tracking-[-0.02em]">
                {title}
              </h1>
              <p className="max-w-[38ch] text-[0.9375rem] leading-relaxed text-muted-foreground sm:text-base">
                {description}
              </p>
            </div>

            {children}

            {footer ? (
              <div className="mt-8 text-sm leading-relaxed text-muted-foreground">{footer}</div>
            ) : null}

            <div className="mt-12 border-t border-border pt-6 lg:hidden">
              <p className="mb-4 text-sm font-medium text-muted-foreground">Today&apos;s edition</p>
              <DigestPreviewCard />
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
