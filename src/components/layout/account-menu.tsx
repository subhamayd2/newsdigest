"use client";

import { useAuth } from "@appwrite.io/react";
import { Bookmark, LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { mapAuthError } from "@/lib/auth/errors";
import { cn } from "@/lib/utils";

function getInitials(name: string | undefined, email: string): string {
  const source = name?.trim() || email;
  const parts = source.split(/[\s@._-]+/).filter(Boolean);

  if (parts.length === 0) {
    return "?";
  }

  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }

  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AccountMenu() {
  const router = useRouter();
  const { user, isLoading, signOut } = useAuth();

  if (isLoading) {
    return <Skeleton className="size-9 rounded-full bg-secondary" />;
  }

  if (!user) {
    return (
      <div className="flex shrink-0 items-center gap-4">
        <Link
          href="/login"
          className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          Sign in
        </Link>
        <Link
          href="/signup"
          className={cn(buttonVariants({ size: "sm" }), "h-9 rounded-lg px-3.5")}
        >
          Create account
        </Link>
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Open account menu"
        className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
      >
        <Avatar className="size-9 bg-primary">
          <AvatarFallback className="bg-transparent text-xs font-medium text-primary-foreground">
            {getInitials(user.name, user.email)}
          </AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="font-normal">
            <span className="block truncate text-sm font-medium text-foreground">
              {user.name || "Your account"}
            </span>
            <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/saved")}>
          <Bookmark aria-hidden="true" /> Saved stories
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push("/settings")}>
          <Settings aria-hidden="true" /> Settings
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          disabled={signOut.isPending}
          onClick={() =>
            signOut.signOut({
              onSuccess: () => {
                router.replace("/");
                router.refresh();
              },
            })
          }
        >
          <LogOut aria-hidden="true" /> {signOut.isPending ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
        {signOut.error ? (
          <p role="alert" className="px-1.5 py-1 text-xs text-destructive">
            {mapAuthError(signOut.error)}
          </p>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
