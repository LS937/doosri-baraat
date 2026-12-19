import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/** A skeleton block in the shape of the real content. No spinners on their own. */
export function Bone({
  w = "100%",
  h = 14,
  r = 4,
  className,
  style,
}: {
  w?: number | string;
  h?: number;
  r?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn("bg-bg-300", className)}
      style={{ width: w, height: h, borderRadius: r, ...style }}
    />
  );
}
