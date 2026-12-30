import { AppHeader } from "@/components/layout/app-header";
import { Skeleton } from "@/components/ui/skeleton";

export default function SettingsLoading() {
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-background text-foreground">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-32 sm:px-8 lg:px-12">
        <AppHeader />

        <div className="grid gap-10 py-8 lg:grid-cols-[minmax(0,0.72fr)_minmax(0,1.28fr)] lg:gap-14 lg:py-12">
          <div className="space-y-4 lg:sticky lg:top-10 lg:self-start">
            <Skeleton className="h-9 w-32 rounded-lg bg-foreground/10" />
            <Skeleton className="h-4 w-36 bg-foreground/10" />
            <Skeleton className="h-12 w-3/4 bg-foreground/10" />
            <Skeleton className="h-16 w-full max-w-sm bg-foreground/10" />
            <Skeleton className="h-28 w-full max-w-sm bg-foreground/10" />
          </div>

          <div className="space-y-3">
            {[0, 1, 2, 3, 4].map((item) => (
              <Skeleton key={item} className="h-28 w-full rounded-2xl bg-foreground/10" />
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
