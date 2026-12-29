"use client";

import { useAuth } from "@appwrite.io/react";
import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { mapAuthError } from "@/lib/auth/errors";

export function SignOutButton() {
  const router = useRouter();
  const { signOut } = useAuth();

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="destructive"
        className="h-11 rounded-lg px-4"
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
        <LogOut aria-hidden="true" />
        {signOut.isPending ? "Signing out…" : "Sign out"}
      </Button>
      {signOut.error ? (
        <p role="alert" className="text-xs leading-relaxed text-destructive">
          {mapAuthError(signOut.error)}
        </p>
      ) : null}
    </div>
  );
}
