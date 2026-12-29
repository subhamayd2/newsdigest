"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Account, Client } from "appwrite";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { AuthAlert } from "@/components/auth/auth-alert";
import { AuthField } from "@/components/auth/auth-field";
import { authButtonClassName, authLinkClassName } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { getAppwritePublicConfig } from "@/lib/appwrite/config";
import { isUserNotFoundError, mapAuthError } from "@/lib/auth/errors";
import { useHydrated } from "@/lib/hooks/use-hydrated";

const forgotPasswordSchema = z.object({
  email: z.email({ error: "Enter a valid email address." }).trim(),
});

type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;

export function ForgotPasswordForm() {
  const hydrated = useHydrated();
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = async (values: ForgotPasswordValues) => {
    setFormError(null);

    try {
      const config = getAppwritePublicConfig();
      const client = new Client()
        .setEndpoint(config.NEXT_PUBLIC_APPWRITE_ENDPOINT)
        .setProject(config.NEXT_PUBLIC_APPWRITE_PROJECT_ID);
      const account = new Account(client);

      await account.createRecovery({
        email: values.email,
        url: `${config.NEXT_PUBLIC_APP_URL.replace(/\/+$/, "")}/reset-password`,
      });
    } catch (error) {
      if (!isUserNotFoundError(error)) {
        setFormError(mapAuthError(error));
        return;
      }
    }

    setSent(true);
  };

  if (sent) {
    return (
      <AuthAlert tone="success">
        <div className="space-y-2">
          <p className="font-medium text-success">Check your inbox</p>
          <p className="text-foreground/75">
            If an account exists for that address, a password reset link is on its way. The link is
            valid for one hour.
          </p>
          <p className="pt-1">
            <Link href="/login" className={authLinkClassName}>
              Back to sign in
            </Link>
          </p>
        </div>
      </AuthAlert>
    );
  }

  return (
    <form
      method="post"
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      aria-busy={isSubmitting}
      onChange={() => {
        if (formError) {
          setFormError(null);
        }
      }}
      className="space-y-5"
    >
      <noscript className="block rounded-xl border border-border bg-card px-4 py-3 text-sm leading-relaxed text-muted-foreground">
        Sending a reset link needs JavaScript. Turn it on in your browser and reload this page.
      </noscript>

      <AuthField
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        disabled={isSubmitting}
        error={errors.email?.message}
        {...register("email")}
      />

      {formError ? <AuthAlert>{formError}</AuthAlert> : null}

      <Button type="submit" className={authButtonClassName} disabled={isSubmitting || !hydrated}>
        {isSubmitting ? "Sending link…" : "Send reset link"}
      </Button>
      <p role="status" className="sr-only">
        {isSubmitting ? "Sending reset link…" : ""}
      </p>
    </form>
  );
}
