import Link from "next/link";

import { AccountMenu } from "@/components/layout/account-menu";
import { Brand } from "@/components/layout/brand";

export function AppHeader() {
  return (
    <header className="flex min-w-0 items-center justify-between gap-3 px-1 py-2">
      <Link
        href="/"
        aria-label="News Digest home"
        className="shrink-0 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        <Brand />
      </Link>
      <AccountMenu />
    </header>
  );
}
