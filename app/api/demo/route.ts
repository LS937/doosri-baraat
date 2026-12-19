import { listAssignments } from "@/lib/db/assignments";
import { getBoard } from "@/lib/db/board";
import { getNow } from "@/lib/db/clock";
import { getDonation } from "@/lib/db/donations";
import { listShelters, listVolunteers } from "@/lib/db/places";
import { isDemoMode } from "@/lib/domain/clock";

/**
 * What the /demo control room needs beyond the public board: the latest
 * donation's trips with their volunteer links, and every shelter's link.
 * These links are private, so this route exists only in demo mode, where every
 * person and place is made up.
 */
export async function GET() {
  if (!isDemoMode()) return Response.json({ error: "Not found" }, { status: 404 });

  const now = await getNow();
  const [board, shelters, volunteers] = await Promise.all([
    getBoard(now),
    listShelters(),
    listVolunteers(),
  ]);
  // The control room follows the newest donation of tonight.
  const donation = [...board.venues].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
  const [trips, full] = donation
    ? await Promise.all([listAssignments(donation.donationId), getDonation(donation.donationId)])
    : [[], undefined];
  const volunteerOf = new Map(volunteers.map((v) => [v.volunteerId, v]));
  const shelterOf = new Map(shelters.map((s) => [s.shelterId, s]));

  return Response.json({
    now: board.now,
    board,
    donation: full && {
      donationId: full.donationId,
      status: full.status,
      servings: full.servings,
      items: full.items,
      pickupName: full.pickupName,
    },
    trips: trips
      // Newest offer first: a later reply-by time means a later offer.
      .sort((a, b) => b.respondBy.localeCompare(a.respondBy))
      .map((t) => ({
        assignmentId: t.assignmentId,
        token: t.token,
        status: t.status,
        servings: t.servings,
        respondBy: t.respondBy,
        volunteer: { name: volunteerOf.get(t.volunteerId)?.name ?? "Volunteer", vehicle: volunteerOf.get(t.volunteerId)?.vehicle ?? "car" },
        shelterId: t.shelterId,
        shelterArea: shelterOf.get(t.shelterId)?.area ?? "Shelter",
      })),
    shelters: shelters
      .map((s) => ({ shelterId: s.shelterId, name: s.name, area: s.area, token: s.token }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  });
}
