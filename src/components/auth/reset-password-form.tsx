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
import { mapAuthError } from "@/lib/auth/errors";
import { useHydrated } from "@/lib/hooks/use-hydrated";

const passwordSchema = z
  .string()
  .min(8, { error: "Use at least 8 characters." })
  .max(256, { error: "Use at most 256 characters." })
  .regex(/[A-Za-z]/, { error: "Include at least one letter." })
  .regex(/[0-9]/, { error: "Include at least one number." });

const resetPasswordSchema = z.object({
  password: passwordSchema,
  confirmPassword: z.string().min(1, { error: "Confirm your new password." }),
});

type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

export function ResetPasswordForm({ userId, secret }: { userId: string; secret: string }) {
  const hydrated = useHydrated();
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const onSubmit = async (values: ResetPasswordValues) => {
    setFormError(null);

    if (values.password !== values.confirmPassword) {
      setError("confirmPassword", { message: "Passwords do not match." });
      return;
    }

    try {
      const config = getAppwritePublicConfig();
      const client = new Client()
        .setEndpoint(config.NEXT_PUBLIC_APPWRITE_ENDPOINT)
        .setProject(config.NEXT_PUBLIC_APPWRITE_PROJECT_ID);
      const account = new Account(client);

      await account.updateRecovery({
        userId,
        secret,
        password: values.password,
      });
    } catch (error) {
      setFormError(mapAuthError(error));
      return;
    }

    setDone(true);
  };

  if (done) {
    return (
      <AuthAlert tone="success">
        <div className="space-y-2">
          <p className="font-medium text-success">Password updated</p>
          <p className="text-foreground/75">You can now sign in with your new password.</p>
          <p className="pt-1">
            <Link href="/login" className={authLinkClassName}>
              Sign in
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
        Setting a password needs JavaScript. Turn it on in your browser and reload this page.
      </noscript>

      <AuthField
        id="password"
        label="New password"
        type="password"
        autoComplete="new-password"
        placeholder="New password"
        hint="At least 8 characters, including a letter and a number."
        disabled={isSubmitting}
        error={errors.password?.message}
        {...register("password")}
      />

      <AuthField
        id="confirmPassword"
        label="Confirm password"
        type="password"
        autoComplete="new-password"
        placeholder="Repeat your new password"
        disabled={isSubmitting}
        error={errors.confirmPassword?.message}
        {...register("confirmPassword")}
      />

      {formError ? <AuthAlert>{formError}</AuthAlert> : null}

      <Button type="submit" className={authButtonClassName} disabled={isSubmitting || !hydrated}>
        {isSubmitting ? "Updating password…" : "Set new password"}
      </Button>
      <p role="status" className="sr-only">
        {isSubmitting ? "Updating password…" : ""}
      </p>
    </form>
  );
}
