import type { Metadata } from "next";
import { ShelterView } from "./shelter-view";

export const metadata: Metadata = {
  title: "Shelter staff · Doosri Baraat",
  // Private link: keep it out of search results.
  robots: { index: false, follow: false },
};

type Props = {
  params: Promise<{ token: string }>;
};

export default async function ShelterPage({ params }: Props) {
  const { token } = await params;
  return <ShelterView token={token} />;
}
