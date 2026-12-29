import { cn } from "@/lib/utils";

export function StoryRail({
  count = 5,
  active = 1,
  className,
}: {
  count?: number;
  active?: number;
  className?: string;
}) {
  const total = Math.max(count, 1);
  const activeIndex = Math.min(Math.max(active, 0), total - 1);

  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative w-[3px] shrink-0 self-stretch overflow-hidden rounded-full bg-foreground/15",
        className,
      )}
    >
      <span
        className="absolute left-0 w-full rounded-full bg-ember"
        style={{
          top: `${(activeIndex / total) * 100}%`,
          height: `${100 / total}%`,
        }}
      />
    </div>
  );
}
