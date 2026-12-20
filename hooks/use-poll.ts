"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Pages poll their API every 2.5 s. The server sends its own `now` (demo time
// in demo mode); we keep the gap to the browser clock so the demo clock and
// countdowns tick between polls.

export type PollState<T> =
  | { kind: "loading" }
  | { kind: "ready"; data: T }
  | { kind: "notFound" }
  | { kind: "tooMany" }
  | { kind: "offline" };

/** `url` null: nothing to poll yet. */
export function usePoll<T extends { now: string }>(url: string | null, intervalMs = 2500) {
  const [state, setState] = useState<PollState<T>>({ kind: "loading" });
  const offset = useRef(0);
  const hasData = useRef(false);

  const refresh = useCallback(async () => {
    if (!url) return;
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (response.status === 404) return setState({ kind: "notFound" });
      if (response.status === 429) {
        // Keep showing what we have; only a first load shows the 429 screen.
        if (!hasData.current) setState({ kind: "tooMany" });
        return;
      }
      if (!response.ok) throw new Error(String(response.status));
      const data = (await response.json()) as T;
      offset.current = new Date(data.now).getTime() - Date.now();
      hasData.current = true;
      setState({ kind: "ready", data });
    } catch {
      // A failed poll keeps the last good data. Only an empty page says offline.
      if (!hasData.current) setState({ kind: "offline" });
    }
  }, [url]);

  useEffect(() => {
    if (!url) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const loop = async () => {
      if (stopped) return;
      if (document.visibilityState === "visible") await refresh();
      timer = setTimeout(loop, intervalMs);
    };
    loop();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [url, refresh, intervalMs]);

  return { state, refresh, setState, offset };
}

/**
 * The server's clock, ticking every second in the browser. State keeps only the
 * browser's clock; the offset is added at render, so the first poll's offset
 * shows at once. (Keeping the finished time in state showed the browser's own
 * clock, hours off in demo mode, for up to a second after data arrived.)
 */
export function useServerNow(offset: { current: number }, everyMs = 1000) {
  const [browserNow, setBrowserNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setBrowserNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return new Date(browserNow + offset.current);
}
