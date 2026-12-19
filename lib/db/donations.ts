import {
  GetCommand,
  PutCommand,
  ScanCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { addMinutes } from "@/lib/domain/clock";
import type { Donation, DonationStatus } from "@/lib/domain/types";
import { db, isConditionFailed, tables } from "./client";

const RUN_LOCK_MINUTES = 2;

export async function getDonation(donationId: string) {
  const { Item } = await db.send(
    new GetCommand({ TableName: tables.donations, Key: { donationId } }),
  );
  return Item as Donation | undefined;
}

/** Every donation. The table is small (one night of demo data), so a scan is fine. */
export async function listDonations() {
  const items: Donation[] = [];
  let start: Record<string, unknown> | undefined;
  do {
    const page = await db.send(
      new ScanCommand({ TableName: tables.donations, ExclusiveStartKey: start }),
    );
    items.push(...((page.Items ?? []) as Donation[]));
    start = page.LastEvaluatedKey;
  } while (start);
  return items;
}

export async function createDonation(donation: Donation) {
  await db.send(
    new PutCommand({
      TableName: tables.donations,
      Item: donation,
      ConditionExpression: "attribute_not_exists(donationId)",
    }),
  );
}

/**
 * Locks the donation for one planning run. Returns null when another run holds
 * the lock, or when the donation is in a state that cannot be planned.
 */
export async function startPlanning(donationId: string, now: Date) {
  try {
    const { Attributes } = await db.send(
      new UpdateCommand({
        TableName: tables.donations,
        Key: { donationId },
        UpdateExpression:
          "SET #status = :planning, runLockUntil = :until, updatedAt = :now",
        ConditionExpression:
          "#status IN (:confirmed, :dispatched, :planning) AND (attribute_not_exists(runLockUntil) OR runLockUntil < :now)",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: {
          ":planning": "PLANNING",
          ":confirmed": "CONFIRMED",
          ":dispatched": "DISPATCHED",
          ":until": addMinutes(now, RUN_LOCK_MINUTES).toISOString(),
          ":now": now.toISOString(),
        },
        ReturnValues: "ALL_NEW",
      }),
    );
    return Attributes as Donation;
  } catch (error) {
    if (isConditionFailed(error)) return null;
    throw error;
  }
}

/** Ends a planning run: sets the result and frees the lock. */
export async function finishPlanning(
  donationId: string,
  status: DonationStatus,
  now: Date,
) {
  await db.send(
    new UpdateCommand({
      TableName: tables.donations,
      Key: { donationId },
      UpdateExpression:
        "SET #status = :status, updatedAt = :now REMOVE runLockUntil",
      ConditionExpression: "#status = :planning",
      ExpressionAttributeNames: { "#status": "status" },
      ExpressionAttributeValues: {
        ":status": status,
        ":planning": "PLANNING",
        ":now": now.toISOString(),
      },
    }),
  );
}

/** Moves the donation only if it is still in one of `from`. */
export async function setDonationStatus(
  donationId: string,
  from: DonationStatus[],
  to: DonationStatus,
  now: Date,
) {
  const values = Object.fromEntries(from.map((s, i) => [`:from${i}`, s]));
  try {
    await db.send(
      new UpdateCommand({
        TableName: tables.donations,
        Key: { donationId },
        UpdateExpression: "SET #status = :to, updatedAt = :now",
        ConditionExpression: `#status IN (${Object.keys(values).join(", ")})`,
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: {
          ...values,
          ":to": to,
          ":now": now.toISOString(),
        },
      }),
    );
    return true;
  } catch (error) {
    if (isConditionFailed(error)) return false;
    throw error;
  }
}
