import type { Metadata } from "next";
import { mapStyleUrl } from "@/lib/ui/map-style";
import { VolunteerView } from "./volunteer-view";

export const metadata: Metadata = {
  title: "Your trip · Doosri Baraat",
  // Private link: keep it out of search results.
  robots: { index: false, follow: false },
};

type Props = {
  params: Promise<{ token: string }>;
};

export default async function VolunteerPage({ params }: Props) {
  const { token } = await params;
  return (
    <VolunteerView
      token={token}
      styleUrl={mapStyleUrl()}
      coordinatorPhone={process.env.COORDINATOR_PHONE || null}
    />
  );
}
