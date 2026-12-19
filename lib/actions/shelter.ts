import { getAssignment, listAssignments } from "@/lib/db/assignments";
import { getDonation, setDonationStatus } from "@/lib/db/donations";
import { addEvent } from "@/lib/db/events";
import { getShelterByToken, receiveTrip, setMealsNeeded } from "@/lib/db/shelters";
import { checkNeed, checkReceived } from "@/lib/domain/shelter";

export type ShelterInput =
  | { action: "set_need"; mealsNeeded: number }
  | { action: "received"; assignmentId: string; servings: number };

export type ShelterResult =
  | { ok: true; changed: boolean; message: string }
  | { ok: false; status: 400 | 404 | 409; message: string };

export async function shelterAction(
  token: string,
  input: ShelterInput,
  now: Date,
): Promise<ShelterResult> {
  const shelter = await getShelterByToken(token);
  if (!shelter) return { ok: false, status: 404, message: "Shelter not found" };

  if (input.action === "set_need") {
    const check = checkNeed(input.mealsNeeded, shelter.mealsReserved);
    if (!check.ok) return { ok: false, status: 400, message: check.reason };
    if (input.mealsNeeded === shelter.mealsNeeded) {
      return { ok: true, changed: false, message: "Saved" };
    }
    const saved = await setMealsNeeded(shelter.shelterId, input.mealsNeeded);
    return saved
      ? { ok: true, changed: true, message: "Saved" }
      : {
          ok: false,
          status: 409,
          message: "More meals were just promised. Please check the number again.",
        };
  }

  const assignment = await getAssignment(input.assignmentId);
  // A trip to another shelter is "not found" here, so a token cannot touch it.
  if (!assignment || assignment.shelterId !== shelter.shelterId) {
    return { ok: false, status: 404, message: "Trip not found" };
  }
  const check = checkReceived(input.servings, assignment.servings);
  if (!check.ok) return { ok: false, status: 400, message: check.reason };

  const move = await receiveTrip(assignment, input.servings, now);
  if (move === "refused") {
    return {
      ok: false,
      status: 409,
      message:
        assignment.status === "DELIVERED"
          ? "Could not save. Please try again."
          : "The volunteer has not marked this delivered yet.",
    };
  }
  if (move === "move") {
    await addEvent(assignment.donationId, now, {
      type: "received",
      title: `${shelter.area} confirmed ${input.servings} plates received`,
      detail:
        input.servings < assignment.servings
          ? `${assignment.servings - input.servings} of ${assignment.servings} plates were missing or spoiled.`
          : undefined,
      data: { assignmentId: assignment.assignmentId },
    });
    await completeIfAllReceived(assignment.donationId, now);
  }
  return { ok: true, changed: move === "move", message: `Received ${input.servings} plates` };
}

/** The donation is done once every plate has a trip and every live trip is received. */
async function completeIfAllReceived(donationId: string, now: Date) {
  const [donation, trips] = await Promise.all([
    getDonation(donationId),
    listAssignments(donationId),
  ]);
  if (!donation || donation.servingsAssigned < donation.servings) return;
  const live = trips.filter((t) => t.status !== "DECLINED" && t.status !== "TIMED_OUT");
  if (live.length > 0 && live.every((t) => t.status === "RECEIVED")) {
    await setDonationStatus(donationId, ["DISPATCHED"], "COMPLETED", now);
  }
}
