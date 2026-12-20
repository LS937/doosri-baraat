// Proves the timeout check: makes a plan through the running app, then runs
// the every-minute check as if 11 minutes had passed with no reply.
// Restart the story first. Start the server with AI_MODE=fallback to spend no
// OpenAI credit; run this script with AI_MODE=fallback too (the re-plan runs here).
// Run: bun scripts/check-timeout.ts [base-url]
import { runTick } from "@/lib/actions/tick";
import { listAssignments } from "@/lib/db/assignments";
import { getNow } from "@/lib/db/clock";
import { addMinutes } from "@/lib/domain/clock";
import { RESPOND_MINUTES } from "@/lib/ai/tools";

const base = process.argv[2] ?? "http://localhost:3000";
const post = async (path: string, body?: unknown) => {
  const r = await fetch(base + path, {
    method: "POST",
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return (await r.json()) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
};

const { draft } = await post("/api/intake", {
  message: "120 plates rajma chawal, Sector 17 banquet, cooked at 9:30, kept hot, ready now",
});
const { donation } = await post("/api/donations", {
  rawMessage: "timeout check",
  items: draft.items,
  isVeg: draft.isVeg,
  servings: draft.servings,
  venueId: draft.suggestedVenueId,
  cookedAt: draft.cookedAt,
  readyAt: draft.readyAt,
  cookedAtConfirmed: true,
  keptHot: true,
  wasChilled: false,
});
await post(`/api/donations/${donation.donationId}/run`);

const show = async (label: string) => {
  const list = await listAssignments(donation.donationId);
  console.log(label, list.map((a) => `${a.volunteerId}:${a.status}`).join(", "));
};
await show("After planning:");

const now = await getNow();
console.log("\nCheck right now (nothing should time out):", await runTick(now));
const later = addMinutes(now, RESPOND_MINUTES + 1);
console.log(`Check at +${RESPOND_MINUTES + 1} min (all open offers time out):`, await runTick(later));
console.log("Same check again (nothing doubles):", await runTick(later));
await show("\nAfter the check:");
