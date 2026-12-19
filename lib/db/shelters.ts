import { ScanCommand, TransactWriteCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { afterReceipt } from "@/lib/domain/shelter";
import type { Assignment, Shelter } from "@/lib/domain/types";
import { getAssignment } from "./assignments";
import { db, isConditionFailed, tables } from "./client";
import { getShelter } from "./places";

// The shelter staff page. Both tables are small (a few dozen rows), so a
// filtered scan is fine and saves adding indexes.

export async function getShelterByToken(token: string) {
  const { Items = [] } = await db.send(
    new ScanCommand({
      TableName: tables.shelters,
      FilterExpression: "#token = :t",
      ExpressionAttributeNames: { "#token": "token" },
      ExpressionAttributeValues: { ":t": token },
    }),
  );
  return Items[0] as Shelter | undefined;
}

/** Every trip to this shelter, any status. */
export async function listShelterTrips(shelterId: string) {
  const items: Assignment[] = [];
  let start: Record<string, unknown> | undefined;
  do {
    const page = await db.send(
      new ScanCommand({
        TableName: tables.assignments,
        FilterExpression: "shelterId = :s",
        ExpressionAttributeValues: { ":s": shelterId },
        ExclusiveStartKey: start,
      }),
    );
    items.push(...((page.Items ?? []) as Assignment[]));
    start = page.LastEvaluatedKey;
  } while (start);
  return items;
}

/**
 * Staff change tonight's need. DynamoDB itself refuses a number below the
 * meals already promised, even if a booking lands at the same moment.
 */
export async function setMealsNeeded(shelterId: string, mealsNeeded: number) {
  try {
    await db.send(
      new UpdateCommand({
        TableName: tables.shelters,
        Key: { shelterId },
        UpdateExpression: "SET mealsNeeded = :n",
        ConditionExpression: "attribute_exists(shelterId) AND mealsReserved <= :n",
        ExpressionAttributeValues: { ":n": mealsNeeded },
      }),
    );
    return true;
  } catch (error) {
    if (isConditionFailed(error)) return false;
    throw error;
  }
}

/**
 * Staff counted the plates: the trip becomes RECEIVED and the shelter's
 * numbers move together. If the need changed at the same moment, read again
 * and retry, so the sums stay right.
 */
export async function receiveTrip(
  assignment: Assignment,
  counted: number,
  now: Date,
): Promise<"move" | "same" | "refused"> {
  if (assignment.status === "RECEIVED") return "same";
  if (assignment.status !== "DELIVERED") return "refused";

  for (let attempt = 0; attempt < 3; attempt++) {
    const shelter = await getShelter(assignment.shelterId);
    if (!shelter) return "refused";
    const next = afterReceipt(shelter, assignment.servings, counted);
    try {
      await db.send(
        new TransactWriteCommand({
          TransactItems: [
            {
              Update: {
                TableName: tables.assignments,
                Key: { assignmentId: assignment.assignmentId },
                UpdateExpression:
                  "SET #status = :to, receivedAt = :now, servingsReceived = :counted",
                ConditionExpression: "#status = :from",
                ExpressionAttributeNames: { "#status": "status" },
                ExpressionAttributeValues: {
                  ":to": "RECEIVED",
                  ":from": "DELIVERED",
                  ":now": now.toISOString(),
                  ":counted": counted,
                },
              },
            },
            {
              Update: {
                TableName: tables.shelters,
                Key: { shelterId: shelter.shelterId },
                UpdateExpression: "SET mealsNeeded = :need, mealsReserved = :reserved",
                ConditionExpression: "mealsNeeded = :oldNeed AND mealsReserved = :oldReserved",
                ExpressionAttributeValues: {
                  ":need": next.mealsNeeded,
                  ":reserved": next.mealsReserved,
                  ":oldNeed": shelter.mealsNeeded,
                  ":oldReserved": shelter.mealsReserved,
                },
              },
            },
          ],
        }),
      );
      return "move";
    } catch (error) {
      if (!(error instanceof TransactionCanceledException)) throw error;
      const fresh = await getAssignment(assignment.assignmentId);
      if (fresh?.status === "RECEIVED") return "same";
      if (fresh?.status !== "DELIVERED") return "refused";
      // Only the shelter's numbers moved meanwhile: try again with fresh ones.
    }
  }
  return "refused";
}
