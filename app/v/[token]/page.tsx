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
  searchParams: Promise<{ embed?: string | string[] }>;
};

export default async function VolunteerPage({ params, searchParams }: Props) {
  const [{ token }, { embed }] = await Promise.all([params, searchParams]);
  return (
    <VolunteerView
      token={token}
      styleUrl={mapStyleUrl()}
      coordinatorPhone={process.env.COORDINATOR_PHONE || null}
      // ?embed=1: panel B of the /demo control room.
      embed={embed === "1"}
    />
  );
}
