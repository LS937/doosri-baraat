import { z } from "zod";
import { volunteerAction } from "@/lib/actions/volunteer";
import { getAssignmentByToken } from "@/lib/db/assignments";
import { getNow } from "@/lib/db/clock";
import { getDonation } from "@/lib/db/donations";
import { allowVisitor } from "@/lib/db/limits";
import { getShelter, getVolunteer } from "@/lib/db/places";
import { addMinutes } from "@/lib/domain/clock";
import { driveMinutes } from "@/lib/domain/geo";
import { checkPickup, deliverBy } from "@/lib/domain/safety";
import { clientIp, readJson, tooMany } from "@/lib/http";

type Context = { params: Promise<{ token: string }> };

/** Everything the volunteer's page shows. The token is the only key. */
export async function GET(_request: Request, { params }: Context) {
  const { token } = await params;
  const assignment = await getAssignmentByToken(token);
  if (!assignment) return Response.json({ error: "Job not found" }, { status: 404 });

  const [donation, shelter, volunteer, now] = await Promise.all([
    getDonation(assignment.donationId),
    getShelter(assignment.shelterId),
    getVolunteer(assignment.volunteerId),
    getNow(),
  ]);

  // The same check the server runs on "Picked up", so a refresh after a
  // blocked pickup still shows "Do not pick up this food".
  let pickupBlocked: { deliverBy: string; etaDelivery: string } | null = null;
  if (donation && shelter && assignment.status === "ACCEPTED" && donation.status === "NEEDS_HUMAN") {
    const minutes = driveMinutes(donation, shelter);
    if (!checkPickup(new Date(donation.safeUntil), now, minutes).ok) {
      pickupBlocked = {
        deliverBy: deliverBy(new Date(donation.safeUntil)).toISOString(),
        etaDelivery: addMinutes(now, minutes).toISOString(),
      };
    }
  }

  return Response.json({
    now: now.toISOString(),
    job: {
      status: assignment.status,
      servings: assignment.servings,
      reason: assignment.reason,
      etaPickup: assignment.etaPickup,
      etaDelivery: assignment.etaDelivery,
      respondBy: assignment.respondBy,
      pickedUpAt: assignment.pickedUpAt ?? null,
      deliveredAt: assignment.deliveredAt ?? null,
      receivedAt: assignment.receivedAt ?? null,
      servingsReceived: assignment.servingsReceived ?? null,
    },
    volunteer: volunteer && {
      name: volunteer.name,
      vehicle: volunteer.vehicle,
      lat: volunteer.lat,
      lng: volunteer.lng,
    },
    pickup: donation && {
      name: donation.pickupName,
      address: donation.pickupAddress,
      lat: donation.lat,
      lng: donation.lng,
      items: donation.items,
      isVeg: donation.isVeg,
      readyAt: donation.readyAt,
      safeUntil: donation.safeUntil,
      deliverBy: deliverBy(new Date(donation.safeUntil)).toISOString(),
      status: donation.status,
    },
    drop: shelter && {
      name: shelter.name,
      area: shelter.area,
      address: shelter.address,
      lat: shelter.lat,
      lng: shelter.lng,
      isPinApproximate: shelter.isPinApproximate,
    },
    pickupBlocked,
  });
}

const body = z.object({
  action: z.enum(["accept", "decline", "picked_up", "delivered"]),
});

/** accept, decline, picked_up, delivered. Pressing twice does nothing extra. */
export async function POST(request: Request, { params }: Context) {
  const { token } = await params;
  const parsed = body.safeParse(await readJson(request));
  if (!parsed.success) {
    return Response.json({ error: "Unknown action" }, { status: 400 });
  }
  if (!(await allowVisitor("volunteerAction", clientIp(request)))) {
    return tooMany();
  }
  const result = await volunteerAction(token, parsed.data.action, await getNow());
  return result.ok
    ? Response.json(result)
    : Response.json(
        { error: result.message, blocked: result.blocked ?? null },
        { status: result.status },
      );
}
