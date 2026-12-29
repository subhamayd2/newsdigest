import "server-only";

import { createNextServerHelpers } from "@appwrite.io/react/server/next";
import { redirect } from "next/navigation";

import { getServerEnv } from "@/lib/env";

export function getServerAuthHelpers() {
  const env = getServerEnv();

  return createNextServerHelpers({
    endpoint: env.NEXT_PUBLIC_APPWRITE_ENDPOINT,
    projectId: env.NEXT_PUBLIC_APPWRITE_PROJECT_ID,
  });
}

export async function getCurrentUser() {
  return getServerAuthHelpers().getLoggedInUser();
}

export async function requireUser(nextPath: string) {
  const user = await getCurrentUser();

  if (!user) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }

  return user;
}
