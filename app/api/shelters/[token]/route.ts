import { z } from "zod";
import { shelterAction } from "@/lib/actions/shelter";
import { getNow } from "@/lib/db/clock";
import { getDonation } from "@/lib/db/donations";
import { allowVisitor } from "@/lib/db/limits";
import { getVolunteer } from "@/lib/db/places";
import { getShelterByToken, listShelterTrips } from "@/lib/db/shelters";
import { addMinutes, isDemoMode } from "@/lib/domain/clock";
import { MAX_SERVINGS } from "@/lib/domain/config";
import { TONIGHT_HOURS } from "@/lib/domain/shelter";
import type { Assignment } from "@/lib/domain/types";
import { clientIp, readJson, tooMany } from "@/lib/http";

type Context = { params: Promise<{ token: string }> };

const ENDED = new Set(["DECLINED", "TIMED_OUT"]);
const ON_THE_WAY = new Set(["OFFERED", "ACCEPTED", "PICKED_UP", "DELIVERED"]);

const tripTime = (a: Assignment) => a.receivedAt ?? a.deliveredAt ?? a.etaDelivery;

/** What the shelter staff page shows. The token is the only key. No phone numbers. */
export async function GET(_request: Request, { params }: Context) {
  const { token } = await params;
  const [shelter, now] = await Promise.all([getShelterByToken(token), getNow()]);
  if (!shelter) return Response.json({ error: "Shelter not found" }, { status: 404 });

  const since = addMinutes(now, -TONIGHT_HOURS * 60);
  const trips = (await listShelterTrips(shelter.shelterId)).filter(
    (a) => !ENDED.has(a.status) && new Date(tripTime(a)) >= since,
  );

  const donationIds = [...new Set(trips.map((t) => t.donationId))];
  const volunteerIds = [...new Set(trips.map((t) => t.volunteerId))];
  const [donations, volunteers] = await Promise.all([
    Promise.all(donationIds.map(getDonation)),
    Promise.all(volunteerIds.map(getVolunteer)),
  ]);
  const donationOf = new Map(donations.filter((d) => !!d).map((d) => [d.donationId, d]));
  const volunteerOf = new Map(volunteers.filter((v) => !!v).map((v) => [v.volunteerId, v]));

  return Response.json({
    now: now.toISOString(),
    shelter: {
      name: shelter.name,
      area: shelter.area,
      mealsNeeded: shelter.mealsNeeded,
      mealsReserved: shelter.mealsReserved,
      acceptsUntil: shelter.acceptsUntil,
      vegOnly: shelter.vegOnly,
      isPinApproximate: shelter.isPinApproximate,
      isDemoData: shelter.isDemoData,
    },
    receivedTonight: trips.reduce((sum, t) => sum + (t.servingsReceived ?? 0), 0),
    onTheWay: trips
      .filter((t) => ON_THE_WAY.has(t.status))
      .reduce((sum, t) => sum + t.servings, 0),
    trips: trips.map((t) => {
      const donation = donationOf.get(t.donationId);
      const volunteer = volunteerOf.get(t.volunteerId);
      return {
        assignmentId: t.assignmentId,
        status: t.status,
        servings: t.servings,
        etaDelivery: t.etaDelivery,
        deliveredAt: t.deliveredAt ?? null,
        receivedAt: t.receivedAt ?? null,
        servingsReceived: t.servingsReceived ?? null,
        volunteer: volunteer && {
          name: volunteer.name,
          vehicle: volunteer.vehicle,
          isDemoData: volunteer.isDemoData,
        },
        food: donation && {
          items: donation.items,
          isVeg: donation.isVeg,
          pickupName: donation.pickupName,
          // Venues are demo venues whenever the app runs in demo mode.
          isDemoData: isDemoMode(),
        },
      };
    }),
  });
}

const body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("set_need"),
    mealsNeeded: z.number().int().min(0).max(MAX_SERVINGS),
  }),
  z.object({
    action: z.literal("received"),
    assignmentId: z.string().min(1).max(64),
    servings: z.number().int().min(0).max(MAX_SERVINGS),
  }),
]);

/** set_need (meals needed tonight) and received (plates counted). Repeats are safe. */
export async function POST(request: Request, { params }: Context) {
  const { token } = await params;
  const parsed = body.safeParse(await readJson(request));
  if (!parsed.success) {
    return Response.json({ error: "Please enter a whole number." }, { status: 400 });
  }
  if (!(await allowVisitor("shelterAction", clientIp(request)))) {
    return tooMany();
  }
  const result = await shelterAction(token, parsed.data, await getNow());
  return result.ok
    ? Response.json(result)
    : Response.json({ error: result.message }, { status: result.status });
}
