"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Glyph } from "./glyphs";

// Bottom centre, --bg-300, glyph + text, 3 s.

export type ToastMessage = { text: string; tone?: "ok" | "stop" };

export function useToast(duration = 3000) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback(
    (text: string, tone: ToastMessage["tone"] = "ok") => {
      clearTimeout(timer.current);
      setToast({ text, tone });
      timer.current = setTimeout(() => setToast(null), duration);
    },
    [duration],
  );
  useEffect(() => () => clearTimeout(timer.current), []);
  return { toast, show };
}

export function ToastView({ toast }: { toast: ToastMessage | null }) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4"
    >
      {toast && (
        <span className="enter-up inline-flex h-10 items-center gap-2.5 rounded-md bg-bg-300 px-3.5 text-[14px] shadow-float">
          <Glyph name={toast.tone === "stop" ? "stopped" : "received"} />
          {toast.text}
        </span>
      )}
    </div>
  );
}
