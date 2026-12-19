import type { Metadata } from "next";
import { isDemoMode } from "@/lib/domain/clock";
import { mapStyleUrl } from "@/lib/ui/map-style";
import { DEMO_COORDINATOR_PHONE, maskPhone } from "@/lib/ui/phone";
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
  const real = process.env.COORDINATOR_PHONE || null;
  // Only a masked number reaches the page. A real call link only outside the demo.
  const coordinator = {
    shown: maskPhone(real ?? DEMO_COORDINATOR_PHONE),
    callable: real && !isDemoMode() ? real : null,
  };
  return (
    <VolunteerView
      token={token}
      styleUrl={mapStyleUrl()}
      coordinator={coordinator}
    />
  );
}
