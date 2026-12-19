import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isDemoMode } from "@/lib/domain/clock";
import { mapStyleUrl } from "@/lib/ui/map-style";
import { ControlRoom } from "./control-room";

export const metadata: Metadata = {
  title: "Control room · Doosri Baraat",
};

/** The demo control room: caterer, volunteer, shelter and map side by side. */
export default function DemoPage() {
  // It shows private links and can wipe the data, so only in demo mode.
  if (!isDemoMode()) notFound();
  return <ControlRoom styleUrl={mapStyleUrl()} />;
}
