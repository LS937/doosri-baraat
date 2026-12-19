"use client";

import type { Board } from "@/lib/db/board";
import { cn } from "@/lib/utils";
import { LiveMap, MapLegend, type MapPin, type MapRoute } from "./live-map";

// Tonight's whole city from GET /api/board: venues, every shelter, and each
// live trip's line. Used by the control room's map panel (and the home page).

export function BoardMap({
  board,
  styleUrl,
  compact = true,
  className,
}: {
  board: Board;
  styleUrl: string | null;
  compact?: boolean;
  className?: string;
}) {
  const pins: MapPin[] = [];
  const routes: MapRoute[] = [];
  const venueOf = new Map(board.venues.map((v) => [v.donationId, v]));
  const shelterOf = new Map(board.shelters.map((s) => [s.shelterId, s]));

  for (const v of board.venues) {
    pins.push({ id: `venue-${v.donationId}`, kind: "venue", lng: v.lng, lat: v.lat, label: v.name });
  }
  for (const s of board.shelters) {
    pins.push({
      id: s.shelterId,
      kind: "shelter",
      lng: s.lng,
      lat: s.lat,
      approx: s.isPinApproximate,
      received: s.deliveredTonight > 0,
      caption: s.area,
      label: s.name,
    });
  }
  board.trips.forEach((t, i) => {
    const venue = venueOf.get(t.donationId);
    const shelter = shelterOf.get(t.shelterId);
    if (!venue || !shelter) return;
    if (t.volunteer) {
      pins.push({ id: `vehicle-${i}`, kind: "vehicle", ...t.volunteer, vehicle: t.vehicle });
      routes.push({ id: `in-${i}`, from: t.volunteer, to: venue, state: t.status === "ACCEPTED" ? "moving" : "planned" });
    }
    routes.push({
      id: `out-${i}`,
      from: venue,
      to: shelter,
      state:
        t.status === "PICKED_UP" ? "moving" : t.status === "DELIVERED" || t.status === "RECEIVED" ? "delivered" : "planned",
    });
  });

  const { totals } = board;
  const stat = (n: number, label: string) => (
    <div className="bg-bg-100 px-3 py-2">
      <div className="font-mono text-[18px] font-medium">{n}</div>
      <div className="text-[11px] text-text-300">{label}</div>
    </div>
  );

  return (
    <div className={cn("relative overflow-hidden", className)}>
      <LiveMap
        pins={pins}
        routes={routes}
        styleUrl={styleUrl}
        compact={compact}
        attribution="long"
        attributionBottom={8}
        padding={{ top: 90, right: 120, bottom: 60, left: 40 }}
        className="absolute inset-0 rounded-md shadow-[inset_0_0_0_1px_var(--line-100)]"
      />
      <div className="absolute top-3 left-3 flex gap-px overflow-hidden rounded-lg bg-bg-100 shadow-float">
        {stat(totals.mealsDelivered, "meals delivered")}
        {stat(totals.tripsActive, "trips active")}
        {stat(totals.sheltersReached, "shelters reached")}
      </div>
      <MapLegend compact />
    </div>
  );
}
