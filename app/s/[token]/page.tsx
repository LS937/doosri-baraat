import type { Metadata } from "next";
import { ShelterView } from "./shelter-view";

export const metadata: Metadata = {
  title: "Shelter staff · Doosri Baraat",
  // Private link: keep it out of search results.
  robots: { index: false, follow: false },
};

type Props = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ embed?: string | string[] }>;
};

export default async function ShelterPage({ params, searchParams }: Props) {
  const [{ token }, { embed }] = await Promise.all([params, searchParams]);
  // ?embed=1: panel C of the /demo control room.
  return <ShelterView token={token} embed={embed === "1"} />;
}
