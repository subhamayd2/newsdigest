import type { Metadata, Viewport } from "next";
import { Fraunces, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

import { Providers } from "@/components/providers";
import { getServerAuthHelpers } from "@/lib/appwrite/auth-server";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "News Digest",
    template: "%s · News Digest",
  },
  description: "One story at a time — bite-sized AI summaries from the topics you choose.",
};

export const viewport: Viewport = {
  themeColor: "#0d0c0b",
  colorScheme: "dark",
  viewportFit: "cover",
};

// Session-aware layout: allow request-time session reads instead of requiring
// the whole app to prerender into a static shell.
export const instant = false;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const session = await getServerAuthHelpers().readSessionCookie();

  return (
    <html
      lang="en"
      className={`dark ${geistSans.variable} ${geistMono.variable} ${fraunces.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <Providers session={session ?? null}>{children}</Providers>
      </body>
    </html>
  );
}
