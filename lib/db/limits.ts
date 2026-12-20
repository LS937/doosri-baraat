import { createHash } from "node:crypto";
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { realNow } from "@/lib/domain/clock";
import { LIMITS } from "@/lib/domain/config";
import { db, isConditionFailed, tables } from "./client";

// Counters for the spam limits. Each counter is one short-lived row in the
// events table; DynamoDB deletes it by itself after `expiresAt` (TTL).
// Limits use the real time, not the demo time.

const HOUR = 3600;
const DAY = 24 * HOUR;

/**
 * Adds one to a counter, unless it already reached `max`. One atomic write,
 * so a burst of parallel requests cannot slip past the limit.
 */
async function take(name: string, max: number, windowSeconds: number) {
  const nowSeconds = Math.floor(realNow().getTime() / 1000);
  const window = Math.floor(nowSeconds / windowSeconds);
  try {
    await db.send(
      new UpdateCommand({
        TableName: tables.events,
        Key: { donationId: `_limit#${name}#${window}`, eventKey: "count" },
        UpdateExpression: "ADD hits :one SET expiresAt = :expires",
        ConditionExpression: "attribute_not_exists(hits) OR hits < :max",
        ExpressionAttributeValues: {
          ":one": 1,
          ":max": max,
          ":expires": (window + 1) * windowSeconds + HOUR,
        },
      }),
    );
    return true;
  } catch (error) {
    if (isConditionFailed(error)) return false;
    throw error;
  }
}

export type LimitedAction =
  | "intake"
  | "plan"
  | "donation"
  | "volunteerAction"
  | "shelterAction"
  | "demoReset";

const perHour: Record<LimitedAction, number> = {
  intake: LIMITS.intakePerVisitorHour,
  plan: LIMITS.planPerVisitorHour,
  donation: LIMITS.donationPerVisitorHour,
  volunteerAction: LIMITS.volunteerActionPerVisitorHour,
  shelterAction: LIMITS.shelterActionPerVisitorHour,
  demoReset: LIMITS.demoResetPerVisitorHour,
};

/** Never store raw IP addresses: keep a salted hash only. */
function visitorKey(ip: string) {
  const salt = process.env.INTERNAL_TICK_SECRET ?? "doosri-baraat";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 20);
}

/** Per-visitor hourly limit. */
export const allowVisitor = (action: LimitedAction, ip: string) =>
  take(`${action}#${visitorKey(ip)}`, perHour[action], HOUR);

/** Site-wide daily cap on trip-offer texts, so the demo cannot flood one phone. */
export const allowSms = () => take("sms", LIMITS.smsPerDay, DAY);

/** Site-wide daily budget of AI calls. Call once per AI request. */
export const allowAiCall = () =>
  take("ai-calls", Number(process.env.AI_CALLS_PER_DAY) || LIMITS.aiCallsPerDay, DAY);
