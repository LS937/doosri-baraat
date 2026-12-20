import { tool } from "ai";
import { nanoid } from "nanoid";
import { z } from "zod";
import { bookAssignment, listAssignments, refusedVolunteerIds } from "@/lib/db/assignments";
import { getDonation } from "@/lib/db/donations";
import { addEvent } from "@/lib/db/events";
import { allowSms } from "@/lib/db/limits";
import { sendOfferSms } from "@/lib/notify/sms";
import { getShelter, getVolunteer, listShelters, listVolunteers } from "@/lib/db/places";
import { addMinutes, formatIst } from "@/lib/domain/clock";
import { roadKm } from "@/lib/domain/geo";
import {
  allowedShelters,
  allowedVolunteers,
  checkAssignment,
  servingsLeft,
} from "@/lib/domain/matching";
import { checkFoodSafety, deliverBy } from "@/lib/domain/safety";
import type { Assignment, Donation } from "@/lib/domain/types";

/** How long a volunteer has to answer an offer. */
export const RESPOND_MINUTES = 10;

export type RunState = {
  donationId: string;
  now: Date;
  escalated: string | null;
};

async function loadDonation(state: RunState): Promise<Donation> {
  const donation = await getDonation(state.donationId);
  if (!donation) throw new Error("Donation not found");
  return donation;
}

const hoursAndMinutes = (minutes: number) =>
  `${Math.floor(minutes / 60)} h ${Math.round(minutes % 60)} min`;

/** Rule check plus safe booking. The agent and the backup planner both use this. */
export async function assignTrip(
  state: RunState,
  input: { shelterId: string; volunteerId: string; servings: number; reason: string },
): Promise<{ ok: true; assignmentId: string; servingsLeft: number } | { ok: false; reason: string }> {
  const { now, donationId } = state;
  const [donation, shelter, volunteer, assignments] = await Promise.all([
    loadDonation(state),
    getShelter(input.shelterId),
    getVolunteer(input.volunteerId),
    listAssignments(donationId),
  ]);
  if (!shelter) return { ok: false, reason: "No shelter with that id" };
  if (!volunteer) return { ok: false, reason: "No volunteer with that id" };

  const check = checkAssignment({
    food: donation,
    shelter,
    volunteer,
    servings: input.servings,
    now,
    refusedIds: refusedVolunteerIds(assignments),
  });
  if (!check.ok) {
    await addEvent(donationId, now, {
      type: "refused",
      title: `Refused: ${volunteer.name} to ${shelter.area}`,
      detail: check.reason,
    });
    return check;
  }

  const assignment: Assignment = {
    assignmentId: nanoid(),
    donationId,
    shelterId: shelter.shelterId,
    volunteerId: volunteer.volunteerId,
    servings: input.servings,
    status: "OFFERED",
    reason: input.reason.split(/\s+/).slice(0, 20).join(" "),
    token: nanoid(24),
    etaPickup: check.trip.etaPickup.toISOString(),
    etaDelivery: check.trip.etaDelivery.toISOString(),
    respondBy: addMinutes(now, RESPOND_MINUTES).toISOString(),
  };
  const booked = await bookAssignment(assignment, shelter, donation);
  if (!booked.ok) {
    await addEvent(donationId, now, {
      type: "refused",
      title: `Could not book ${volunteer.name}`,
      detail: booked.reason,
    });
    return booked;
  }

  const minutesAway = Math.round(
    (check.trip.etaPickup.getTime() - now.getTime()) / 60_000,
  );
  // Demo: the text goes to the owner's verified phone, not the made-up volunteer.
  const sms = await sendOfferSms(
    {
      volunteerName: volunteer.name,
      servings: input.servings,
      shelterName: shelter.name,
      respondBy: new Date(assignment.respondBy),
      token: assignment.token,
    },
    allowSms,
  );
  await addEvent(donationId, now, {
    type: "assigned",
    title: `${input.servings} plates to ${shelter.area}: ${volunteer.name} offered pickup`,
    detail:
      `${volunteer.name} is about ${minutesAway} min away. Estimated arrival ${formatIst(check.trip.etaDelivery)}.` +
      (sms.sent ? " Offer sent by SMS (Amazon SNS)." : ""),
    data: {
      assignmentId: assignment.assignmentId,
      shelterId: shelter.shelterId,
      volunteerId: volunteer.volunteerId,
      servings: input.servings,
    },
  });
  return {
    ok: true,
    assignmentId: assignment.assignmentId,
    servingsLeft: servingsLeft(donation) - input.servings,
  };
}

export function makeTools(state: RunState) {
  const { now, donationId } = state;

  return {
    checkFoodSafety: tool({
      description: "Check whether the donation is still within its food-safety window.",
      inputSchema: z.object({}),
      execute: async () => {
        const donation = await loadDonation(state);
        const result = checkFoodSafety(
          {
            cookedAt: donation.cookedAt,
            keptHot: donation.keptHot,
            servings: donation.servings,
            pickupName: donation.pickupName,
          },
          now,
        );
        if (result.verdict !== "OK") {
          await addEvent(donationId, now, {
            type: "safety",
            title: "Outside the safety window",
            detail: result.reason,
          });
          return { verdict: result.verdict, reason: result.reason };
        }
        const limit = deliverBy(new Date(result.safeUntil));
        await addEvent(donationId, now, {
          type: "safety",
          title: `Within the safety window: ${hoursAndMinutes(result.minutesLeft)} left`,
          detail: `Food must reach a shelter by ${formatIst(limit)}.`,
        });
        return {
          verdict: "OK",
          minutesLeft: result.minutesLeft,
          mustArriveBy: formatIst(limit),
          servingsLeftToPlace: servingsLeft(donation),
        };
      },
    }),

    findShelters: tool({
      description:
        "List shelters that can still take food tonight and can be reached in time. Only these are allowed.",
      inputSchema: z.object({}),
      execute: async () => {
        const [donation, shelters] = await Promise.all([
          loadDonation(state),
          listShelters(),
        ]);
        const options = allowedShelters(donation, shelters, now);
        await addEvent(donationId, now, {
          type: "shelters",
          title: `${options.length} shelter${options.length === 1 ? "" : "s"} can be reached in time`,
          detail: options
            .map((o) => `${o.shelter.area}: needs ${o.mealsStillNeeded}`)
            .join(" · "),
        });
        return {
          servingsLeftToPlace: servingsLeft(donation),
          shelters: options.map((o) => ({
            shelterId: o.shelter.shelterId,
            name: o.shelter.name,
            area: o.shelter.area,
            mealsStillNeeded: o.mealsStillNeeded,
            earliestArrival: formatIst(o.earliestDelivery),
            closesAt: formatIst(new Date(o.shelter.acceptsUntil)),
            distanceKm: Math.round(roadKm(donation, o.shelter) * 10) / 10,
          })),
        };
      },
    }),

    findVolunteers: tool({
      description:
        "List volunteers who are free and can carry food to this shelter in time. Only these are allowed. Give the servings you plan to send there: volunteers who can carry all of it come first.",
      inputSchema: z.object({
        shelterId: z.string(),
        servings: z
          .number()
          .int()
          .nullable()
          .describe("Servings you plan to send to this shelter, or null"),
      }),
      execute: async ({ shelterId, servings }) => {
        const [donation, shelter, volunteers, assignments] = await Promise.all([
          loadDonation(state),
          getShelter(shelterId),
          listVolunteers(),
          listAssignments(donationId),
        ]);
        if (!shelter) return { error: "No shelter with that id" };
        const options = allowedVolunteers(
          donation,
          shelter,
          volunteers,
          now,
          refusedVolunteerIds(assignments),
        );
        await addEvent(donationId, now, {
          type: "volunteers",
          title: `${options.length} volunteer${options.length === 1 ? "" : "s"} can reach ${shelter.area} in time`,
        });
        // Nearest first, but one vehicle that fits the whole share beats several.
        const share = servings ?? 0;
        const sorted = [...options].sort(
          (a, b) =>
            Number(b.volunteer.maxServings >= share) -
            Number(a.volunteer.maxServings >= share),
        );
        return {
          volunteers: sorted.map((o) => ({
            volunteerId: o.volunteer.volunteerId,
            name: o.volunteer.name,
            vehicle: o.volunteer.vehicle,
            maxServings: o.volunteer.maxServings,
            canCarryAll: share > 0 ? o.volunteer.maxServings >= share : null,
            pickupAt: formatIst(o.etaPickup),
            arrivesAt: formatIst(o.etaDelivery),
          })),
        };
      },
    }),

    assignPickup: tool({
      description:
        "Offer one trip to a volunteer. The code re-checks every rule and may refuse with a reason.",
      inputSchema: z.object({
        shelterId: z.string(),
        volunteerId: z.string(),
        servings: z.number().int(),
        reason: z.string().describe("At most 20 words, for the volunteer"),
      }),
      execute: (input) => assignTrip(state, input),
    }),

    escalateToHuman: tool({
      description: "Hand the donation to a person, with the exact reason.",
      inputSchema: z.object({ reason: z.string() }),
      execute: async ({ reason }) => {
        state.escalated = reason;
        await addEvent(donationId, now, {
          type: "escalated",
          title: "Needs a person",
          detail: reason,
        });
        return { ok: true };
      },
    }),
  };
}
