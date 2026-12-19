import { runDispatch } from "@/lib/ai/dispatcher";
import {
  getAssignmentByToken,
  markDelivered,
  releaseAssignment,
  stepAssignment,
} from "@/lib/db/assignments";
import { getDonation, setDonationStatus } from "@/lib/db/donations";
import { addEvent } from "@/lib/db/events";
import { getShelter, getVolunteer } from "@/lib/db/places";
import { addMinutes } from "@/lib/domain/clock";
import { driveMinutes } from "@/lib/domain/geo";
import { checkPickup, deliverBy } from "@/lib/domain/safety";

export type VolunteerAction = "accept" | "decline" | "picked_up" | "delivered";

/** Why the pickup was stopped, with the two times the volunteer page shows. */
export type PickupBlock = { deliverBy: string; etaDelivery: string };

export type ActionResult =
  | { ok: true; changed: boolean; message: string }
  | { ok: false; status: 404 | 409; message: string; blocked?: PickupBlock };

export async function volunteerAction(
  token: string,
  action: VolunteerAction,
  now: Date,
): Promise<ActionResult> {
  const assignment = await getAssignmentByToken(token);
  if (!assignment) return { ok: false, status: 404, message: "Job not found" };
  const volunteer = await getVolunteer(assignment.volunteerId);
  const name = volunteer?.name ?? "The volunteer";
  const { donationId } = assignment;

  const done = (move: "move" | "same" | "refused", message: string): ActionResult =>
    move === "refused"
      ? { ok: false, status: 409, message: `This trip is already ${assignment.status.toLowerCase().replace("_", " ")}, so that is not possible now.` }
      : { ok: true, changed: move === "move", message };

  if (action === "accept") {
    const move = await stepAssignment(assignment, "ACCEPTED", now);
    if (move === "move") {
      await addEvent(donationId, now, {
        type: "accepted",
        title: `${name} accepted`,
        data: { assignmentId: assignment.assignmentId },
      });
    }
    return done(move, "Thank you. Head to the pickup.");
  }

  if (action === "decline") {
    const move = await releaseAssignment(assignment, "DECLINED", now);
    if (move === "move") {
      await addEvent(donationId, now, {
        type: "declined",
        title: `${name} can't do it`,
        detail: `${assignment.servings} plates need a new volunteer.`,
        data: { assignmentId: assignment.assignmentId },
      });
      // Re-plan inside this request; the page says "finding someone else" meanwhile.
      await runDispatch(
        donationId,
        now,
        `${name} declined a trip of ${assignment.servings} plates to ${assignment.shelterId}.`,
      );
    }
    return done(move, "Thanks for letting us know. We are finding someone else.");
  }

  if (action === "picked_up") {
    // Third safety check: will the food still arrive in time from here?
    const [donation, shelter] = await Promise.all([
      getDonation(donationId),
      getShelter(assignment.shelterId),
    ]);
    if (donation && shelter && assignment.status === "ACCEPTED") {
      const minutesToShelter = driveMinutes(donation, shelter);
      const check = checkPickup(new Date(donation.safeUntil), now, minutesToShelter);
      if (!check.ok) {
        await addEvent(donationId, now, {
          type: "pickup_blocked",
          title: "Pickup stopped by the safety check",
          detail: check.reason,
        });
        await setDonationStatus(donationId, ["DISPATCHED", "PLANNING"], "NEEDS_HUMAN", now);
        return {
          ok: false,
          status: 409,
          message: `Do not pick up: ${check.reason}`,
          blocked: {
            deliverBy: deliverBy(new Date(donation.safeUntil)).toISOString(),
            etaDelivery: addMinutes(now, minutesToShelter).toISOString(),
          },
        };
      }
    }
    const move = await stepAssignment(assignment, "PICKED_UP", now);
    if (move === "move") {
      await addEvent(donationId, now, {
        type: "picked_up",
        title: `${name} picked up ${assignment.servings} plates`,
        data: { assignmentId: assignment.assignmentId },
      });
    }
    return done(move, "Food picked up. Drive to the shelter.");
  }

  const move = await markDelivered(assignment, now);
  if (move === "move") {
    await addEvent(donationId, now, {
      type: "delivered",
      title: `${name} delivered ${assignment.servings} plates`,
      data: { assignmentId: assignment.assignmentId },
    });
  }
  return done(move, "Delivered. Thank you!");
}
