"use client";

import { useAuth } from "@appwrite.io/react";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { AuthAlert } from "@/components/auth/auth-alert";
import { AuthField } from "@/components/auth/auth-field";
import { authButtonClassName } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { mapAuthError } from "@/lib/auth/errors";
import { useHydrated } from "@/lib/hooks/use-hydrated";

const signInSchema = z.object({
  email: z.email({ error: "Enter a valid email address." }).trim(),
  password: z.string().min(1, { error: "Enter your password." }),
});

type SignInValues = z.infer<typeof signInSchema>;

export function SignInForm({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const { signIn } = useAuth();
  const hydrated = useHydrated();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });

  const pending = signIn.isPending;

  const onSubmit = (values: SignInValues) => {
    setFormError(null);
    signIn.emailPassword({
      email: values.email,
      password: values.password,
      onSuccess: () => {
        router.replace(nextPath);
        router.refresh();
      },
      onError: (error) => {
        setFormError(mapAuthError(error));
      },
    });
  };

  return (
    <form
      method="post"
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      aria-busy={pending}
      onChange={() => {
        if (formError) {
          setFormError(null);
        }
      }}
      className="space-y-5"
    >
      <noscript className="block rounded-xl border border-border bg-card px-4 py-3 text-sm leading-relaxed text-muted-foreground">
        Signing in needs JavaScript. Turn it on in your browser and reload this page.
      </noscript>

      <AuthField
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        disabled={pending}
        error={errors.email?.message}
        {...register("email")}
      />

      <AuthField
        id="password"
        label="Password"
        labelAccessory={
          <Link
            href="/forgot-password"
            className="text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-primary hover:underline"
          >
            Forgot password?
          </Link>
        }
        type="password"
        autoComplete="current-password"
        placeholder="Your password"
        disabled={pending}
        error={errors.password?.message}
        {...register("password")}
      />

      {formError ? <AuthAlert>{formError}</AuthAlert> : null}

      <Button type="submit" className={authButtonClassName} disabled={pending || !hydrated}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
      <p role="status" className="sr-only">
        {pending ? "Signing in…" : ""}
      </p>
    </form>
  );
}
