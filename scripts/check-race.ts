// Plan test 7: two donations want the same volunteer at the same moment.
// Uses the real tables, then resets the demo. Needs DEMO_MODE=true.
// Run: bun scripts/check-race.ts
import { nanoid } from "nanoid";
import { bookAssignment } from "@/lib/db/assignments";
import { getNow } from "@/lib/db/clock";
import { createDonation } from "@/lib/db/donations";
import { getShelter } from "@/lib/db/places";
import { resetDemo } from "@/lib/demo/reset";
import type { Assignment, Donation } from "@/lib/domain/types";

await resetDemo();
const now = await getNow();
const shelter = (await getShelter("sector-19"))!;

const donation = (): Donation => ({
  donationId: nanoid(),
  rawMessage: "race test",
  items: ["rice"],
  isVeg: true,
  servings: 50,
  servingsAssigned: 0,
  pickupName: "Banquet hall, Sector 17",
  pickupAddress: "",
  lat: 30.739,
  lng: 76.781,
  cookedAt: now.toISOString(),
  readyAt: now.toISOString(),
  keptHot: true,
  safeUntil: now.toISOString(),
  status: "PLANNING",
  replanCount: 0,
  createdAt: now.toISOString(),
  updatedAt: now.toISOString(),
});
const trip = (d: Donation): Assignment => ({
  assignmentId: nanoid(),
  donationId: d.donationId,
  shelterId: shelter.shelterId,
  volunteerId: "simran",
  servings: 40,
  status: "OFFERED",
  reason: "race test",
  token: nanoid(24),
  etaPickup: now.toISOString(),
  etaDelivery: now.toISOString(),
  respondBy: now.toISOString(),
});

const [a, b] = [donation(), donation()];
await Promise.all([createDonation(a), createDonation(b)]);
const results = await Promise.all([
  bookAssignment(trip(a), shelter, a),
  bookAssignment(trip(b), shelter, b),
]);
console.log(JSON.stringify(results));
const wins = results.filter((r) => r.ok).length;
// DynamoDB may cancel both when two transactions touch the same rows at the
// same instant. That is safe; what must never happen is two winners.
console.log(wins <= 1 ? `PASS: ${wins} booking won, never two` : `FAIL: ${wins} bookings won`);

await resetDemo();
console.log("Demo data reset.");
process.exit(wins <= 1 ? 0 : 1);
