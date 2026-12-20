import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { isDemoMode } from "@/lib/domain/clock";
import { ControlRoom } from "./control-room";

export const metadata: Metadata = {
  title: "See how it works · Doosri Baraat",
};

/** A guided walk through the app: caterer, volunteer, shelter, map. */
export default async function DemoPage() {
  // Decide at request time, not at build time.
  await connection();
  // It shows private links and can wipe the data, so only in demo mode.
  if (!isDemoMode()) notFound();
  return <ControlRoom />;
}
