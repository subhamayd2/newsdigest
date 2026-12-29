import type { Metadata } from "next";

import { ComingSoonPage } from "@/components/layout/coming-soon-page";
import { requireOnboardedUser } from "@/lib/preferences/server";

export const metadata: Metadata = {
  title: "Saved stories",
};

export const instant = false;

export default async function SavedPage() {
  await requireOnboardedUser("/saved");

  return (
    <ComingSoonPage
      label="Coming soon"
      title="Saved stories"
      description="Stories you save will appear here, ready when you are."
    />
  );
}
