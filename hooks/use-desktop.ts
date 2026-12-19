"use client";

import { useSyncExternalStore } from "react";

// The one breakpoint from the handoff: 1024 px and wider is desktop.
const QUERY = "(min-width: 1024px)";

const subscribe = (onChange: () => void) => {
  const list = window.matchMedia(QUERY);
  list.addEventListener("change", onChange);
  return () => list.removeEventListener("change", onChange);
};

export function useDesktop() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
