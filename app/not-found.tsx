import type { Metadata } from "next";
import { NotFoundState } from "@/components/ui/state-screen";
import { PUBLIC_NAV, TopBar } from "@/components/ui/top-bar";

export const metadata: Metadata = {
  title: "Link not valid · Doosri Baraat",
  robots: { index: false, follow: false },
};

/** State404: any address that does not exist (and /demo when demo mode is off). */
export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar nav={PUBLIC_NAV} />
      <NotFoundState />
    </div>
  );
}
