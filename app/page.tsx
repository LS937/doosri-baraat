import type { Metadata } from "next";
import { isDemoMode } from "@/lib/domain/clock";
import { mapStyleUrl } from "@/lib/ui/map-style";
import { HomeView } from "./home-view";

export const metadata: Metadata = {
  title: "Doosri Baraat · Tonight's leftover wedding food, on its way to night shelters",
};

/** The public live map: tonight's trips across Chandigarh. */
export default function Home() {
  return <HomeView styleUrl={mapStyleUrl()} demo={isDemoMode()} />;
}
