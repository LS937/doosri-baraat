import type { Board } from "@/lib/db/board";
import type { MapPin, MapRoute } from "./live-map";

// Tonight's whole city from GET /api/board, as map pins and lines: venues,
// every shelter, and each live trip's line (the home page's live map).

export function boardLayers(
  board: Board,
  { selected, onShelter }: { selected?: string | null; onShelter?: (shelterId: string) => void } = {},
) {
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
      selected: s.shelterId === selected,
      caption: s.area,
      label: `${s.name}: show details`,
      onClick: onShelter && (() => onShelter(s.shelterId)),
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
  return { pins, routes };
}
