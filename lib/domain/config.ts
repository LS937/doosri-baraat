// Every assumption in one place. Times worked out from these are "estimated".

/** FSSAI: eat within 4 hours. We count from when cooking finished (our stricter reading). */
export const SAFE_HOURS = 4;
/** Our own buffer, so the shelter has time to serve. */
export const SERVING_BUFFER_MINUTES = 30;

/** Roads are longer than a straight line. */
export const ROAD_FACTOR = 1.4;
export const AVERAGE_SPEED_KMH = 22;
export const LOADING_MINUTES = 10;

/** A vehicle smaller than this is not worth a trip. */
export const MIN_VEHICLE_SERVINGS = 20;

/** A trip smaller than this is refused, unless it is all that is left. */
export const MIN_TRIP_SERVINGS = 20;

/** Biggest donation the app accepts in one go. */
export const MAX_SERVINGS = 5000;

/**
 * Spam and flooding limits. Per visitor per hour, and for the whole site per
 * day. The daily AI cap is what protects the OpenAI credits: once it is used
 * up, message reading pauses and planning falls back to the rule-based planner.
 */
export const LIMITS = {
  intakePerVisitorHour: 10,
  planPerVisitorHour: 10,
  donationPerVisitorHour: 10,
  volunteerActionPerVisitorHour: 60,
  /** Meals-needed taps and "Confirm received" on the shelter page. */
  shelterActionPerVisitorHour: 120,
  /** "Reset demo" wipes every table, so keep it rare. */
  demoResetPerVisitorHour: 6,
  aiCallsPerDay: 300,
  /** Trip-offer texts to the owner's phone, site-wide. */
  smsPerDay: 25,
} as const;

/** The demo story always starts at 10:45 PM IST. */
export const DEMO_START_HOUR = 22;
export const DEMO_START_MINUTE = 45;
