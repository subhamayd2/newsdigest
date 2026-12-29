import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthShell, authLinkClassName } from "@/components/auth/auth-shell";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { getCurrentUser } from "@/lib/appwrite/auth-server";

export const metadata: Metadata = {
  title: "Create account",
};

export const instant = false;

export default async function SignupPage() {
  const user = await getCurrentUser();

  if (user) {
    redirect("/");
  }

  return (
    <AuthShell
      title="Create account"
      description="Choose your topics and get the day's news, one story at a time."
      footer={
        <p>
          Already have an account?{" "}
          <Link href="/login" className={authLinkClassName}>
            Sign in
          </Link>
        </p>
      }
    >
      <SignUpForm />
    </AuthShell>
  );
}
