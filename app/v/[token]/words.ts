// Volunteer page text. English only for now: Hindi was cut on 19 Dec 2026
// (the design had it for one screen only) and may come back later.

const en = {
  newTrip: (name: string) => `New trip for you, ${name}`,
  replyBy: "Reply by",
  plates: "plates",
  veg: "Veg",
  nonVeg: "Non-veg",
  whyYou: "Why you:",
  pickup: "Pickup",
  ready: "Ready",
  pickupAt: "pickup",
  est: "est.",
  drop: "Drop",
  approx: "approximate location",
  arrival: "Arrival",
  deadline: "Deadline",
  mustReach: "Must reach the shelter by",
  withinWindow: "Within the safety window",
  directions: "Directions",
  accept: "Accept trip",
  accepting: "Accepting…",
  cantDo: "Can't do it",
  accepted: "Accepted · head to the pickup",
  pickedUpTitle: "Food picked up · drive to the shelter",
  deliveredTitle: "Delivered · waiting for the shelter",
  step: (n: number) => `Step ${n} of 3`,
  stepAccepted: "Accepted",
  stepPickedUp: "Picked up",
  stepDelivered: "Delivered",
  pickedUpButton: "Picked up the food",
  deliveredButton: "Delivered",
  saving: "Saving…",
  handOver: "Hand the food to the shelter staff. They will count the plates and confirm.",
};

export type Words = typeof en;

export const w: Words = en;
