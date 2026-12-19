import { addMinutes } from "@/lib/domain/clock";
import { TONIGHT_HOURS } from "@/lib/domain/shelter";
import type { Assignment, AssignmentStatus } from "@/lib/domain/types";
import { listAssignments } from "./assignments";
import { listDonations } from "./donations";
import { listShelters, listVolunteers } from "./places";

// The public picture of tonight: what the live map and the control room's map
// panel show. No tokens, no phone numbers. Volunteer positions are shared only
// for demo volunteers (made-up people), never for real ones.

const ACTIVE: AssignmentStatus[] = ["OFFERED", "ACCEPTED", "PICKED_UP"];
const DELIVERED: AssignmentStatus[] = ["DELIVERED", "RECEIVED"];

export type Board = Awaited<ReturnType<typeof getBoard>>;

export async function getBoard(now: Date) {
  const since = addMinutes(now, -TONIGHT_HOURS * 60);
  const [donations, shelters, volunteers] = await Promise.all([
    listDonations(),
    listShelters(),
    listVolunteers(),
  ]);
  const tonight = donations.filter(
    (d) => new Date(d.createdAt) >= since && d.status !== "DRAFT",
  );
  const trips: Assignment[] = (
    await Promise.all(tonight.map((d) => listAssignments(d.donationId)))
  ).flat();
  const volunteerOf = new Map(volunteers.map((v) => [v.volunteerId, v]));
  const live = trips.filter((t) => t.status !== "DECLINED" && t.status !== "TIMED_OUT");

  const delivered = live.filter((t) => DELIVERED.includes(t.status));
  const receivedAt = new Map<string, number>();
  for (const t of delivered) {
    receivedAt.set(t.shelterId, (receivedAt.get(t.shelterId) ?? 0) + (t.servingsReceived ?? t.servings));
  }

  return {
    now: now.toISOString(),
    totals: {
      mealsDelivered: delivered.reduce((sum, t) => sum + (t.servingsReceived ?? t.servings), 0),
      tripsActive: live.filter((t) => ACTIVE.includes(t.status)).length,
      sheltersReached: receivedAt.size,
    },
    venues: tonight.map((d) => ({
      donationId: d.donationId,
      name: d.pickupName,
      lat: d.lat,
      lng: d.lng,
      status: d.status,
      servings: d.servings,
      safeUntil: d.safeUntil,
      createdAt: d.createdAt,
    })),
    shelters: shelters.map((s) => ({
      shelterId: s.shelterId,
      name: s.name,
      area: s.area,
      lat: s.lat,
      lng: s.lng,
      isPinApproximate: s.isPinApproximate,
      mealsNeeded: s.mealsNeeded,
      mealsReserved: s.mealsReserved,
      acceptsUntil: s.acceptsUntil,
      vegOnly: s.vegOnly,
      isDemoData: s.isDemoData,
      deliveredTonight: receivedAt.get(s.shelterId) ?? 0,
    })),
    trips: live.map((t) => {
      const v = volunteerOf.get(t.volunteerId);
      const showVolunteer = v?.isDemoData && (t.status === "OFFERED" || t.status === "ACCEPTED");
      return {
        donationId: t.donationId,
        shelterId: t.shelterId,
        status: t.status,
        servings: t.servings,
        etaDelivery: t.etaDelivery,
        vehicle: v?.vehicle ?? "car",
        volunteer: showVolunteer ? { lat: v.lat, lng: v.lng } : null,
      };
    }),
  };
}
