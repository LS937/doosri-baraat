import type { AssignmentStatus, Vehicle } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { hhmm } from "@/lib/ui/format";
import { Glyph, Icon } from "./glyphs";
import { Time } from "./rows";
import { TRIP_STATUS } from "./status-chip";

// One volunteer trip on the plan step. A declined trip fades to 45% with its
// plates struck through.

export type TripCardData = {
  status: AssignmentStatus;
  volunteerName: string;
  vehicle: Vehicle;
  servings: number;
  from: string;
  to: string;
  etaPickup: string;
  etaDelivery: string;
  reason: string;
  /** Demo only: link to the volunteer's page. */
  href?: string;
};

export function TripCard({ trip }: { trip: TripCardData }) {
  const status = TRIP_STATUS[trip.status];
  const gone = trip.status === "DECLINED" || trip.status === "TIMED_OUT";
  // Food has arrived: green tick and green word, like "Received".
  const arrived = trip.status === "DELIVERED" || trip.status === "RECEIVED";
  return (
    <article
      className={cn(
        "flex flex-col gap-2.5 rounded-md bg-bg-000 px-4 py-3.5 shadow-group",
        gone && "opacity-45",
      )}
    >
      <div className="flex items-center gap-2 text-[13px]">
        <Glyph name={arrived ? "received" : status.glyph} />
        <span className={cn(arrived && "text-green")}>{status.label}</span>
        <div className="flex-1" />
        <span className="flex items-center gap-1.5 text-text-200">
          <Icon name={trip.vehicle === "scooter" ? "scooter" : "car"} size={14} color="#A1A1A1" />
          {trip.volunteerName}
        </span>
      </div>
      <div className="flex items-baseline gap-2.5">
        <span
          className={cn(
            "font-mono text-[32px] leading-[34px] font-medium tracking-[-0.03em]",
            gone && "line-through",
          )}
        >
          {trip.servings}
        </span>
        <span className={cn("text-[14px] text-text-200", gone && "line-through")}>
          plates · {trip.from} → {trip.to}
        </span>
      </div>
      <div className="text-[13px] text-text-200">
        Pickup <Time className="text-text-100">{hhmm(trip.etaPickup)}</Time> est. · arrival{" "}
        <Time className="text-text-100">{hhmm(trip.etaDelivery)}</Time> est.
      </div>
      {trip.reason && (
        <div className="text-[12px] leading-[18px] text-text-300">“{trip.reason}”</div>
      )}
      {trip.href && !gone && (
        <a href={trip.href} target="_blank" rel="noopener" className="text-[12px] text-text-200">
          Open volunteer page
        </a>
      )}
    </article>
  );
}
