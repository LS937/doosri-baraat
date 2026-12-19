// Volunteer page text. English for every state; Hindi for the offer screen,
// which is the only Hindi screen in the design (HindiOffer). Names, places,
// food items and the agent's reason come from the data and stay as written.

export type Lang = "en" | "hi";

const en = {
  newTrip: (name: string) => `New trip for you, ${name}`,
  replyBy: "Reply by",
  replyByAfter: "",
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
  mustReachAfter: "",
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

const hi: Partial<typeof en> = {
  newTrip: (name: string) => `${name}, आपके लिए नई ट्रिप`,
  replyBy: "",
  replyByAfter: "तक जवाब दें",
  plates: "प्लेट",
  veg: "शाकाहारी",
  nonVeg: "मांसाहारी",
  whyYou: "",
  pickup: "पिकअप",
  ready: "",
  pickupAt: "पिकअप",
  est: "अनुमानित",
  drop: "पहुँचाना",
  approx: "अनुमानित जगह",
  arrival: "पहुँच",
  deadline: "समय सीमा",
  mustReach: "",
  mustReachAfter: "तक रैन बसेरे पहुँचाना है",
  withinWindow: "सुरक्षित समय के अंदर",
  directions: "रास्ता",
  accept: "ट्रिप स्वीकार करें",
  cantDo: "यह ट्रिप नहीं हो पाएगी",
};

export type Words = typeof en & { lang: Lang };

/** Hindi where the design has it, English everywhere else. */
export function words(lang: Lang): Words {
  return { ...en, ...(lang === "hi" ? hi : {}), lang };
}
