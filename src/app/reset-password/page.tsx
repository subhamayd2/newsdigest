import type { Metadata } from "next";
import Link from "next/link";

import { AuthShell, authLinkClassName } from "@/components/auth/auth-shell";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata: Metadata = {
  title: "Choose a new password",
};

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const params = await searchParams;
  const userId = firstParam(params.userId);
  const secret = firstParam(params.secret);
  const hasResetCredentials = Boolean(userId && secret);

  return (
    <AuthShell
      title={hasResetCredentials ? "Choose a new password" : "Reset link missing or invalid"}
      description={
        hasResetCredentials
          ? "Pick a strong password to finish resetting your account."
          : "This reset link is incomplete or has expired. Request a new one to continue."
      }
      footer={
        <p>
          Need a new link?{" "}
          <Link href="/forgot-password" className={authLinkClassName}>
            Request a password reset
          </Link>
        </p>
      }
    >
      {hasResetCredentials ? (
        <ResetPasswordForm userId={userId!} secret={secret!} />
      ) : (
        <Link href="/forgot-password" className={authLinkClassName}>
          Request a new reset link
        </Link>
      )}
    </AuthShell>
  );
}
