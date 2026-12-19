import type { AssignmentStatus, DonationStatus } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { Glyph, type GlyphName } from "./glyphs";

// UI-HANDOFF.md section 4. A status is always a glyph plus a word.

export const DONATION_STATUS: Record<DonationStatus, { glyph: GlyphName; label: string }> = {
  DRAFT: { glyph: "waiting", label: "Draft" },
  CONFIRMED: { glyph: "done", label: "Confirmed" },
  PLANNING: { glyph: "waiting", label: "Planning…" },
  DISPATCHED: { glyph: "progress", label: "Volunteers on the way" },
  COMPLETED: { glyph: "received", label: "Delivered" },
  NEEDS_HUMAN: { glyph: "stopped", label: "Needs a person" },
  EXPIRED: { glyph: "stopped", label: "Safety window ended" },
};

export const TRIP_STATUS: Record<AssignmentStatus, { glyph: GlyphName; label: string }> = {
  OFFERED: { glyph: "waiting", label: "Waiting for reply" },
  ACCEPTED: { glyph: "accepted", label: "Accepted" },
  PICKED_UP: { glyph: "progress", label: "Food picked up" },
  DELIVERED: { glyph: "done", label: "Delivered" },
  RECEIVED: { glyph: "received", label: "Received by shelter" },
  DECLINED: { glyph: "declined", label: "Declined" },
  TIMED_OUT: { glyph: "noReply", label: "No reply" },
};

type ChipProps = { className?: string; bare?: boolean };

/** Bordered 28 px chip. `bare` drops the box, for inline use. */
export function StatusChip({
  glyph,
  label,
  className,
  bare,
}: ChipProps & { glyph: GlyphName; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-[13px]",
        !bare && "h-7 rounded-md bg-bg-000 px-2.5 shadow-group",
        className,
      )}
    >
      <Glyph name={glyph} />
      {label}
    </span>
  );
}

export const DonationStatusChip = ({ status, ...rest }: ChipProps & { status: DonationStatus }) => (
  <StatusChip {...DONATION_STATUS[status]} {...rest} />
);

export const TripStatusChip = ({ status, ...rest }: ChipProps & { status: AssignmentStatus }) => (
  <StatusChip {...TRIP_STATUS[status]} {...rest} />
);
