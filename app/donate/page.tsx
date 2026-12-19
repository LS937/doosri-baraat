import type { Metadata } from "next";
import { getNow } from "@/lib/db/clock";
import { demoVenues } from "@/lib/demo/seed-data";
import { isDemoMode, realNow } from "@/lib/domain/clock";
import { mapStyleUrl } from "@/lib/ui/map-style";
import { DonateView } from "./donate-view";

export const metadata: Metadata = {
  title: "Report food · Doosri Baraat",
};

type Props = { searchParams: Promise<{ d?: string | string[]; embed?: string | string[] }> };

/** Caterer's page: describe the food, check the card, watch the plan. */
export default async function DonatePage({ searchParams }: Props) {
  const { d, embed } = await searchParams;
  // ?d=<donation id> keeps the plan on screen after a refresh.
  const id = typeof d === "string" && /^[\w-]{1,40}$/.test(d) ? d : null;
  // Demo time lives in the database. If it cannot be read, the page still
  // opens; the API calls then show their own errors.
  const now = await getNow().catch(() => realNow());
  return (
    <DonateView
      venues={demoVenues.map((v) => ({ venueId: v.venueId, name: v.name }))}
      serverNow={now.toISOString()}
      styleUrl={mapStyleUrl()}
      demo={isDemoMode()}
      initialId={id}
      // ?embed=1: panel A of the /demo control room.
      embed={embed === "1"}
    />
  );
}
