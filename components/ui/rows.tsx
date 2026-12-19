import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Icon } from "./glyphs";

// Groups of rows (pickup / drop / deadline): black box, 1 px ring, 1 px dividers.

export function RowGroup({ children, className }: { children: ReactNode; className?: string }) {
  const rows = (Array.isArray(children) ? children : [children]).filter(Boolean);
  return (
    <div className={cn("rounded-md bg-bg-000 shadow-group", className)}>
      {rows.map((row, i) => (
        <Fragment key={i}>
          {i > 0 && <div className="h-px bg-line-100" />}
          {row}
        </Fragment>
      ))}
    </div>
  );
}

/** Label above, value, optional grey line, optional control on the right. */
export function Row({
  label,
  value,
  sub,
  right,
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 px-3.5 py-3">
      <div className="min-w-0 flex-1">
        <div className="text-[12px] font-medium text-text-300">{label}</div>
        <div className="mt-0.5 text-[15px]">{value}</div>
        {sub && <div className="mt-px text-[13px] text-text-200">{sub}</div>}
      </div>
      {right}
    </div>
  );
}

/** Inline time in Geist Mono 14. */
export function Time({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("font-mono text-[14px]", className)}>{children}</span>;
}

export function DirectionsLink({
  lat,
  lng,
  label = "Directions",
}: {
  lat: number;
  lng: number;
  label?: string;
}) {
  return (
    <a
      href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex h-8 flex-none items-center gap-1.5 rounded-md bg-bg-100 px-2.5 text-[13px] font-medium text-text-100 no-underline shadow-ring hover:bg-bg-200"
    >
      <Icon name="directions" size={13} color="#A1A1A1" />
      {label}
    </a>
  );
}
