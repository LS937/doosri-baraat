import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { deliverBy } from "@/lib/domain/safety";
import { hhmm, hoursMinutesLong } from "@/lib/ui/format";
import { Icon } from "./glyphs";
import { Time } from "./rows";

// "Safety window" box on the confirm step. The times come from
// lib/domain/safety, the same rules the server checks.

export function SafetyCountdown({
  safeUntil,
  now,
  blocked,
  className,
}: {
  /** null: the cooking time is not known yet. */
  safeUntil: Date | null;
  now: Date;
  /** Set when the food cannot be sent whatever the time (chilled). */
  blocked?: string | null;
  className?: string;
}) {
  const box = cn("flex flex-col gap-2 rounded-md bg-bg-000 px-4 py-3.5 shadow-group", className);
  const head = (icon: ReactNode, right: ReactNode, color: string) => (
    <div className="flex items-center gap-2">
      {icon}
      <span className="text-[12px] font-medium text-text-300">Safety window</span>
      <div className="flex-1" />
      <span className={cn("font-mono text-[18px] whitespace-nowrap", color)}>{right}</span>
    </div>
  );
  const shield = <Icon name="shield" size={16} color="#E5A54B" />;

  if (blocked) {
    return (
      <div className={box}>
        {head(<Icon name="shield" size={16} color="#FF6166" />, "Blocked", "text-red")}
        <div className="text-[14px] leading-5">{blocked}</div>
      </div>
    );
  }
  if (!safeUntil) {
    return (
      <div className={box}>
        {head(shield, "—", "text-marigold")}
        <div className="text-[14px] leading-5">Enter the cooking time to see the safety window.</div>
      </div>
    );
  }

  const limit = deliverBy(safeUntil);
  const left = (limit.getTime() - now.getTime()) / 60_000;
  if (left <= 0) {
    return (
      <div className={box} role="status">
        {head(<Icon name="alert" size={16} color="#FF6166" />, "Safety window ended", "text-red")}
        <div className="text-[14px] leading-5">This food can no longer be sent.</div>
      </div>
    );
  }
  const soon = left < 30;
  return (
    <div className={box}>
      {head(
        soon ? <Icon name="alert" size={16} color="#E5A54B" /> : shield,
        soon ? "Less than 30 min" : `${hoursMinutesLong(left)} left`,
        "text-marigold",
      )}
      <div className="text-[14px] leading-5">
        Within the safety window until <Time className="text-text-100">{hhmm(safeUntil.toISOString())}</Time>. Must
        reach a shelter by <Time className="text-text-100">{hhmm(limit.toISOString())}</Time>.
      </div>
    </div>
  );
}
