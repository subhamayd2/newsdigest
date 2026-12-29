import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthShell, authLinkClassName } from "@/components/auth/auth-shell";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { getCurrentUser } from "@/lib/appwrite/auth-server";

export const metadata: Metadata = {
  title: "Reset password",
};

export const instant = false;

export default async function ForgotPasswordPage() {
  const user = await getCurrentUser();

  if (user) {
    redirect("/");
  }

  return (
    <AuthShell
      title="Reset password"
      description="Enter your email and we'll send you a reset link if an account exists."
      footer={
        <p>
          Remembered your password?{" "}
          <Link href="/login" className={authLinkClassName}>
            Back to sign in
          </Link>
        </p>
      }
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
