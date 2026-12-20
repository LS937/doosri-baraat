import { runDispatch } from "@/lib/ai/dispatcher";
import { listOpenOffers, releaseAssignment } from "@/lib/db/assignments";
import { addEvent } from "@/lib/db/events";
import { getVolunteer } from "@/lib/db/places";
import { formatIst } from "@/lib/domain/clock";
import { byDonation, expiredOffers } from "@/lib/domain/timeouts";

export type TickResult = { checked: number; timedOut: number; replanned: string[] };

/**
 * The every-minute check (EventBridge Scheduler -> Lambda -> /api/internal/tick).
 * Marks unanswered offers "No reply" and re-plans each donation once.
 * Safe to run twice at once: the status change is conditional, so a second
 * run finds nothing to move and does not re-plan again.
 */
export async function runTick(now: Date): Promise<TickResult> {
  const open = await listOpenOffers();
  const expired = expiredOffers(open, now);
  const replanned: string[] = [];
  let timedOut = 0;

  for (const [donationId, offers] of byDonation(expired)) {
    const names: string[] = [];
    for (const offer of offers) {
      if ((await releaseAssignment(offer, "TIMED_OUT", now)) !== "move") continue;
      timedOut++;
      const name = (await getVolunteer(offer.volunteerId))?.name ?? "The volunteer";
      names.push(name);
      await addEvent(donationId, now, {
        type: "declined",
        title: `${name} did not reply in time`,
        detail: `No answer by ${formatIst(new Date(offer.respondBy))}. ${offer.servings} plates need a new volunteer.`,
        data: { assignmentId: offer.assignmentId, timedOut: true },
      });
    }
    if (names.length === 0) continue;
    try {
      await runDispatch(donationId, now, `${names.join(", ")} did not reply in time.`);
      replanned.push(donationId);
    } catch (error) {
      // One donation failing must not stop the others.
      console.error("Tick re-plan failed", donationId, error);
    }
  }
  return { checked: open.length, timedOut, replanned };
}
