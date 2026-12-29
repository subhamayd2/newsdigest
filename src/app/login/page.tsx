import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthShell, authLinkClassName } from "@/components/auth/auth-shell";
import { SignInForm } from "@/components/auth/sign-in-form";
import { getCurrentUser } from "@/lib/appwrite/auth-server";
import { safeNextPath } from "@/lib/auth/redirect";

export const metadata: Metadata = {
  title: "Sign in",
};

export const instant = false;

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const nextPath = safeNextPath(rawNext);
  const user = await getCurrentUser();

  if (user) {
    redirect(nextPath);
  }

  return (
    <AuthShell
      title="Sign in"
      description="Sign in to continue reading today's edition."
      footer={
        <p>
          New to News Digest?{" "}
          <Link href="/signup" className={authLinkClassName}>
            Create account
          </Link>
        </p>
      }
    >
      <SignInForm nextPath={nextPath} />
    </AuthShell>
  );
}
