import type { Metadata } from "next";
import { connection } from "next/server";
import { isDemoMode } from "@/lib/domain/clock";
import { mapStyleUrl } from "@/lib/ui/map-style";
import { HomeView } from "./home-view";

export const metadata: Metadata = {
  title: "Doosri Baraat · Tonight's leftover wedding food, on its way to night shelters",
};

/** The public live map: tonight's trips across Chandigarh. */
export default async function Home() {
  // Read the demo flag and map key at request time, not at build time.
  await connection();
  return <HomeView styleUrl={mapStyleUrl()} demo={isDemoMode()} />;
}
