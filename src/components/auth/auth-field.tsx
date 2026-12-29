import type { ComponentProps, ReactNode } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type AuthFieldProps = Omit<ComponentProps<"input">, "id" | "className"> & {
  id: string;
  label: ReactNode;
  labelAccessory?: ReactNode;
  error?: string;
  hint?: ReactNode;
};

export function AuthField({
  id,
  label,
  labelAccessory,
  error,
  hint,
  ...inputProps
}: AuthFieldProps) {
  const describedBy =
    [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") ||
    undefined;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={id} className="text-[0.8125rem] font-medium text-foreground/85">
          {label}
        </Label>
        {labelAccessory}
      </div>
      <Input
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className="h-12 rounded-lg border-border bg-card px-3.5 text-base text-foreground placeholder:text-muted-foreground/55 focus-visible:border-primary/60 focus-visible:ring-3 focus-visible:ring-primary/15 disabled:opacity-60 md:text-[0.9375rem]"
        {...inputProps}
      />
      {hint ? (
        <p id={`${id}-hint`} className="text-xs leading-relaxed text-muted-foreground/80">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-[0.8125rem] leading-relaxed text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
