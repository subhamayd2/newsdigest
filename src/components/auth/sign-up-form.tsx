"use client";

import { useAuth } from "@appwrite.io/react";
import { zodResolver } from "@hookform/resolvers/zod";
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

const signUpSchema = z.object({
  name: z.string().trim().max(128, { error: "Name must be 128 characters or fewer." }).optional(),
  email: z.email({ error: "Enter a valid email address." }).trim(),
  password: z
    .string()
    .min(8, { error: "Use at least 8 characters." })
    .max(256, { error: "Use at most 256 characters." })
    .regex(/[A-Za-z]/, { error: "Include at least one letter." })
    .regex(/[0-9]/, { error: "Include at least one number." }),
});

type SignUpValues = z.infer<typeof signUpSchema>;

export function SignUpForm() {
  const router = useRouter();
  const { signUp } = useAuth();
  const hydrated = useHydrated();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { name: "", email: "", password: "" },
  });

  const pending = signUp.isPending;

  const onSubmit = (values: SignUpValues) => {
    setFormError(null);
    signUp.emailPassword({
      email: values.email,
      password: values.password,
      name: values.name?.trim() || undefined,
      onSuccess: () => {
        router.replace("/onboarding");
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
        Creating an account needs JavaScript. Turn it on in your browser and reload this page.
      </noscript>

      <AuthField
        id="name"
        label="Name"
        type="text"
        autoComplete="name"
        placeholder="Your name (optional)"
        disabled={pending}
        error={errors.name?.message}
        {...register("name")}
      />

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
        type="password"
        autoComplete="new-password"
        placeholder="Create a password"
        hint="At least 8 characters, including a letter and a number."
        disabled={pending}
        error={errors.password?.message}
        {...register("password")}
      />

      {formError ? <AuthAlert>{formError}</AuthAlert> : null}

      <Button type="submit" className={authButtonClassName} disabled={pending || !hydrated}>
        {pending ? "Creating account…" : "Create account"}
      </Button>
      <p role="status" className="sr-only">
        {pending ? "Creating account…" : ""}
      </p>
    </form>
  );
}
