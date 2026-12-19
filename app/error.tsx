"use client";

import { useEffect } from "react";
import { NetworkState } from "@/components/ui/state-screen";
import { PUBLIC_NAV, TopBar } from "@/components/ui/top-bar";

/** A page failed to load (usually the server could not be reached). StateNetwork. */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar nav={PUBLIC_NAV} />
      <NetworkState onRetry={retry} text="Check your internet connection, then try again." />
    </div>
  );
}
