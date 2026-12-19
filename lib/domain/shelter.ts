import { MAX_SERVINGS } from "./config";
import type { Check } from "./types";

// Rules for the shelter staff page. Plain code, so the page and the server
// agree and nothing depends on the AI.

/** "Tonight" on the shelter page: trips from the last 12 hours. */
export const TONIGHT_HOURS = 12;

/** Meals needed tonight can never go below what volunteers already promised. */
export function checkNeed(mealsNeeded: number, mealsReserved: number): Check {
  if (!Number.isInteger(mealsNeeded) || mealsNeeded < 0) {
    return { ok: false, reason: "Enter a whole number of meals" };
  }
  if (mealsNeeded > MAX_SERVINGS) {
    return { ok: false, reason: `At most ${MAX_SERVINGS} meals` };
  }
  if (mealsNeeded < mealsReserved) {
    return {
      ok: false,
      reason: `${mealsReserved} meals are already promised, so the number cannot go below that`,
    };
  }
  return { ok: true };
}

/** Staff may count fewer plates than were sent (missing or spoiled), never more. */
export function checkReceived(counted: number, sent: number): Check {
  if (!Number.isInteger(counted) || counted < 0) {
    return { ok: false, reason: "Enter a whole number of plates" };
  }
  if (counted > sent) {
    return { ok: false, reason: `Only ${sent} plates were sent` };
  }
  return { ok: true };
}

/**
 * After a receipt: the trip's promised meals stop counting as promised, and
 * the meals that arrived come off tonight's need.
 */
export const afterReceipt = (
  shelter: { mealsNeeded: number; mealsReserved: number },
  sent: number,
  counted: number,
) => ({
  mealsNeeded: Math.max(0, shelter.mealsNeeded - counted),
  mealsReserved: Math.max(0, shelter.mealsReserved - sent),
});
