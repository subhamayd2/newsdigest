import { Brand } from "@/components/layout/brand";

export default function AppLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="Loading"
      className="flex min-h-dvh flex-1 flex-col bg-background text-foreground"
    >
      <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="py-2">
          <Brand />
        </div>
        <div className="mt-24 space-y-4">
          <div className="h-3 w-32 rounded-full bg-foreground/10" />
          <div className="h-9 w-full rounded-lg bg-foreground/10" />
          <div className="h-9 w-3/4 rounded-lg bg-foreground/10" />
          <div className="h-20 w-full rounded-xl bg-foreground/10" />
        </div>
      </div>
    </main>
  );
}
