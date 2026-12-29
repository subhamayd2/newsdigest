import { Feed } from "@/components/feed/feed";
import { FeedHeader } from "@/components/feed/feed-header";
import type { FeedPage, FeedView } from "@/lib/stories/types";

export function FeedShell({
  view,
  signedIn,
  initialPage,
}: {
  view: FeedView;
  signedIn: boolean;
  initialPage: FeedPage;
}) {
  return (
    <main className="relative h-dvh overflow-hidden bg-background text-foreground">
      <div className="relative mx-auto h-dvh w-full max-w-[480px] sm:border-x sm:border-border">
        <FeedHeader view={view} signedIn={signedIn} />
        <Feed key={view} initialPage={initialPage} view={view} />
      </div>

      <p className="pointer-events-none fixed right-6 bottom-4 hidden text-xs text-muted-foreground lg:block">
        ↑ ↓ or j k to move between stories
      </p>
    </main>
  );
}
