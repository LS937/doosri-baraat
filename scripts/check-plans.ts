// Plan test 5 through the real agent, 10 times: 200 plates from Sector 17 must
// be split so every plate has a shelter and no shelter gets more than it needs.
// Each run restarts the story first. Uses OpenAI credit (10 agent runs, a few
// cents with gpt-4o-mini). Texts are switched off here.
// Run: bun scripts/check-plans.ts [runs]
import { nanoid } from "nanoid";
import { runDispatch } from "@/lib/ai/dispatcher";
import { listAssignments } from "@/lib/db/assignments";
import { getNow } from "@/lib/db/clock";
import { createDonation } from "@/lib/db/donations";
import { listShelters } from "@/lib/db/places";
import { demoVenues } from "@/lib/demo/seed-data";
import { resetDemo } from "@/lib/demo/reset";
import { addMinutes } from "@/lib/domain/clock";
import { checkFoodSafety } from "@/lib/domain/safety";
import type { Donation } from "@/lib/domain/types";

process.env.SMS_ENABLED = "false";
const runs = Number(process.argv[2]) || 10;
const venue = demoVenues.find((v) => v.venueId === "venue-sector-17")!;
let passed = 0;

for (let run = 1; run <= runs; run++) {
  await resetDemo();
  const now = await getNow();
  const open = new Map((await listShelters()).map((s) => [s.shelterId, s.mealsNeeded - s.mealsReserved]));
  const cookedAt = addMinutes(now, -105).toISOString(); // 21:00 when the story is at 22:45
  const safety = checkFoodSafety({ cookedAt, keptHot: true, wasChilled: false, servings: 200, pickupName: venue.name }, now);
  if (safety.verdict !== "OK") throw new Error(`Setup failed: ${safety.reason}`);
  const donation: Donation = {
    donationId: nanoid(),
    rawMessage: "200 plates dal and rice left, Sector 17 banquet, cooked at 9, still hot, ready now",
    items: ["dal", "rice"],
    isVeg: true,
    servings: 200,
    servingsAssigned: 0,
    pickupName: venue.name,
    pickupAddress: venue.address,
    lat: venue.lat,
    lng: venue.lng,
    cookedAt,
    readyAt: now.toISOString(),
    keptHot: true,
    safeUntil: safety.safeUntil,
    status: "CONFIRMED",
    replanCount: 0,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
  await createDonation(donation);

  const started = Date.now();
  const result = await runDispatch(donation.donationId, now);
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  const trips = (await listAssignments(donation.donationId)).filter((a) => a.status === "OFFERED");
  const placed = trips.reduce((sum, t) => sum + t.servings, 0);
  const perShelter = new Map<string, number>();
  for (const t of trips) perShelter.set(t.shelterId, (perShelter.get(t.shelterId) ?? 0) + t.servings);
  const overfilled = [...perShelter].filter(([id, n]) => n > (open.get(id) ?? 0));
  const volunteers = new Set(trips.map((t) => t.volunteerId));

  const problems = [
    !result.ok && `run failed: ${result.reason}`,
    result.ok && result.planner !== "ai" && "the backup planner made this plan, not the AI",
    placed !== 200 && `${placed} of 200 plates placed`,
    overfilled.length > 0 && `over need: ${overfilled.map(([id, n]) => `${id} got ${n}, needs ${open.get(id)}`).join(", ")}`,
    volunteers.size !== trips.length && "one volunteer got two trips",
  ].filter(Boolean);
  if (problems.length === 0) passed++;
  console.log(
    `Run ${run}: ${problems.length ? "FAIL" : "PASS"} in ${seconds}s · ` +
      trips.map((t) => `${t.servings} -> ${t.shelterId} (${t.volunteerId})`).join(", ") +
      (problems.length ? `\n   ${problems.join("; ")}` : ""),
  );
}

await resetDemo();
console.log(`\n${passed} of ${runs} plans valid. Story restarted for the live site.`);
process.exit(passed === runs ? 0 : 1);
