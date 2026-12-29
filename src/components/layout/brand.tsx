import { cn } from "@/lib/utils";

export function Brand({
  className,
  wordmarkClassName,
}: {
  className?: string;
  wordmarkClassName?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-foreground", className)}>
      <span
        aria-hidden="true"
        className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-ember font-display text-lg leading-none font-medium text-ember-foreground"
      >
        N
      </span>
      <span
        className={cn(
          "font-display text-lg leading-none font-medium whitespace-nowrap",
          wordmarkClassName,
        )}
      >
        News Digest
      </span>
    </span>
  );
}
