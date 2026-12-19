import type { ReactNode } from "react";
import { Time } from "./rows";

// 4 px bar with "90 of 200 plates accepted by a volunteer".

export function ProgressBar({
  done,
  total,
  right,
}: {
  done: number;
  total: number;
  /** Small grey note on the right, e.g. "110 waiting for Harpreet's reply". */
  right?: ReactNode;
}) {
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline gap-2 text-[14px]">
        <span>
          <Time className="text-text-100">{done}</Time> of <Time className="text-text-100">{total}</Time> plates
          accepted by a volunteer
        </span>
        <div className="flex-1" />
        {right && <span className="hidden text-[12px] text-text-300 lg:inline">{right}</span>}
      </div>
      <div
        className="h-1 overflow-hidden rounded-[2px] bg-bg-300"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-label="Plates accepted by a volunteer"
      >
        <div className="h-full bg-marigold transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
      {right && <span className="-mt-0.5 text-[12px] text-text-300 lg:hidden">{right}</span>}
    </div>
  );
}
