import type { Assignment } from "./types";

// The timeout rule, in plain code. An offer that nobody answered by its
// reply-by time counts as "No reply": the volunteer and plates are freed and
// the agent plans again, exactly as if the volunteer had declined.

/** Offers still waiting for an answer after their reply-by time. */
export function expiredOffers(assignments: Assignment[], now: Date) {
  return assignments.filter(
    (a) => a.status === "OFFERED" && new Date(a.respondBy).getTime() <= now.getTime(),
  );
}

/** Groups by donation, so each donation is re-planned once per check. */
export function byDonation(assignments: Assignment[]) {
  const groups = new Map<string, Assignment[]>();
  for (const a of assignments) groups.set(a.donationId, [...(groups.get(a.donationId) ?? []), a]);
  return groups;
}
