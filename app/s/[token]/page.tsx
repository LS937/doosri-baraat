import type { Metadata } from "next";
import { ShelterView } from "./shelter-view";

export const metadata: Metadata = {
  title: "Shelter staff · Doosri Baraat",
  // Private link: keep it out of search results.
  robots: { index: false, follow: false },
};

export default async function ShelterPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ShelterView token={token} />;
}
