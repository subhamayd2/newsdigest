"use client";

import { AppwriteProvider } from "@appwrite.io/react";
import type { ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";
import { getAppwritePublicConfig } from "@/lib/appwrite/config";

export function Providers({ session, children }: { session?: string | null; children: ReactNode }) {
  const config = getAppwritePublicConfig();

  return (
    <AppwriteProvider
      endpoint={config.NEXT_PUBLIC_APPWRITE_ENDPOINT}
      projectId={config.NEXT_PUBLIC_APPWRITE_PROJECT_ID}
      ssr={{ session: session ?? null, basePath: "/api/appwrite" }}
    >
      {children}
      <Toaster position="top-center" />
    </AppwriteProvider>
  );
}
