import { listAssignments } from "@/lib/db/assignments";
import { getNow } from "@/lib/db/clock";
import { getDonation } from "@/lib/db/donations";
import { listEvents } from "@/lib/db/events";
import { getShelter, getVolunteer } from "@/lib/db/places";
import { isDemoMode } from "@/lib/domain/clock";

/** Donation, its trips and its agent steps. Pages poll this every 2.5 seconds. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const donation = await getDonation(id);
  if (!donation) return Response.json({ error: "Not found" }, { status: 404 });

  const [assignments, events, now] = await Promise.all([
    listAssignments(id),
    listEvents(id),
    getNow(),
  ]);

  // Names and places for the trip cards and the map. Only what the page shows:
  // no phone numbers, and a shelter's own link stays private.
  const shelterIds = [...new Set(assignments.map((a) => a.shelterId))];
  const volunteerIds = [...new Set(assignments.map((a) => a.volunteerId))];
  const [shelters, volunteers] = await Promise.all([
    Promise.all(shelterIds.map(getShelter)),
    Promise.all(volunteerIds.map(getVolunteer)),
  ]);

  return Response.json({
    now: now.toISOString(),
    isDemoTime: isDemoMode(),
    donation,
    // Volunteer links are private. The demo control room needs them, so only
    // demo mode shares them.
    assignments: assignments.map(({ token, ...rest }) =>
      isDemoMode() ? { ...rest, token } : rest,
    ),
    shelters: shelters.flatMap((s) =>
      s
        ? [{ shelterId: s.shelterId, name: s.name, area: s.area, lat: s.lat, lng: s.lng, isPinApproximate: s.isPinApproximate }]
        : [],
    ),
    volunteers: volunteers.flatMap((v) =>
      v ? [{ volunteerId: v.volunteerId, name: v.name, vehicle: v.vehicle, lat: v.lat, lng: v.lng }] : [],
    ),
    events,
  });
}
