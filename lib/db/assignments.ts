import {
  GetCommand,
  QueryCommand,
  ScanCommand,
  TransactWriteCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { moveAssignment } from "@/lib/domain/status";
import type {
  Assignment,
  AssignmentStatus,
  Donation,
  Shelter,
} from "@/lib/domain/types";
import { db, isConditionFailed, tables } from "./client";

export const ACTIVE: AssignmentStatus[] = [
  "OFFERED",
  "ACCEPTED",
  "PICKED_UP",
  "DELIVERED",
  "RECEIVED",
];

export async function getAssignment(assignmentId: string) {
  const { Item } = await db.send(
    new GetCommand({ TableName: tables.assignments, Key: { assignmentId } }),
  );
  return Item as Assignment | undefined;
}

export async function getAssignmentByToken(token: string) {
  const { Items = [] } = await db.send(
    new QueryCommand({
      TableName: tables.assignments,
      IndexName: "token-index",
      KeyConditionExpression: "#token = :t",
      ExpressionAttributeNames: { "#token": "token" },
      ExpressionAttributeValues: { ":t": token },
    }),
  );
  return Items[0] as Assignment | undefined;
}

export async function listAssignments(donationId: string) {
  const { Items = [] } = await db.send(
    new QueryCommand({
      TableName: tables.assignments,
      IndexName: "donationId-index",
      KeyConditionExpression: "donationId = :d",
      ExpressionAttributeValues: { ":d": donationId },
    }),
  );
  return Items as Assignment[];
}

/**
 * Every offer still waiting for a reply. A scan with a filter: the table holds
 * one night of trips, so this stays small. A status index would replace it at scale.
 */
export async function listOpenOffers() {
  const offers: Assignment[] = [];
  let start: Record<string, unknown> | undefined;
  do {
    const page = await db.send(
      new ScanCommand({
        TableName: tables.assignments,
        FilterExpression: "#status = :offered",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: { ":offered": "OFFERED" },
        ExclusiveStartKey: start,
      }),
    );
    offers.push(...((page.Items ?? []) as Assignment[]));
    start = page.LastEvaluatedKey;
  } while (start);
  return offers;
}

/** Volunteers who said no, or did not answer, for this donation. */
export const refusedVolunteerIds = (assignments: Assignment[]) =>
  assignments
    .filter((a) => a.status === "DECLINED" || a.status === "TIMED_OUT")
    .map((a) => a.volunteerId);

/**
 * Books a trip: saves the offer, reserves the volunteer, the shelter's meals
 * and the donation's servings. All four happen together or none do, and each
 * one re-checks its own limit inside DynamoDB, so two runs racing for the same
 * volunteer or the same meals cannot both win.
 */
export async function bookAssignment(
  assignment: Assignment,
  shelter: Shelter,
  donation: Donation,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const n = assignment.servings;
  try {
    await db.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Put: {
              TableName: tables.assignments,
              Item: assignment,
              ConditionExpression: "attribute_not_exists(assignmentId)",
            },
          },
          {
            Update: {
              TableName: tables.volunteers,
              Key: { volunteerId: assignment.volunteerId },
              UpdateExpression: "SET currentAssignmentId = :a",
              ConditionExpression:
                "available = :yes AND attribute_not_exists(currentAssignmentId)",
              ExpressionAttributeValues: {
                ":a": assignment.assignmentId,
                ":yes": true,
              },
            },
          },
          {
            Update: {
              TableName: tables.shelters,
              Key: { shelterId: shelter.shelterId },
              UpdateExpression: "SET mealsReserved = mealsReserved + :n",
              // DynamoDB cannot add inside a condition, so compare with
              // need - n, and make sure the need has not changed meanwhile.
              ConditionExpression:
                "mealsNeeded = :needed AND mealsReserved <= :max",
              ExpressionAttributeValues: {
                ":n": n,
                ":needed": shelter.mealsNeeded,
                ":max": shelter.mealsNeeded - n,
              },
            },
          },
          {
            Update: {
              TableName: tables.donations,
              Key: { donationId: donation.donationId },
              UpdateExpression: "SET servingsAssigned = servingsAssigned + :n",
              ConditionExpression:
                "#status = :planning AND servingsAssigned <= :max",
              ExpressionAttributeNames: { "#status": "status" },
              ExpressionAttributeValues: {
                ":n": n,
                ":planning": "PLANNING",
                ":max": donation.servings - n,
              },
            },
          },
        ],
      }),
    );
    return { ok: true };
  } catch (error) {
    if (!(error instanceof TransactionCanceledException)) throw error;
    const failed = (error.CancellationReasons ?? []).findIndex(
      (r) => r.Code === "ConditionalCheckFailed",
    );
    const reasons = [
      "This trip was already saved",
      "Volunteer was just booked for another job",
      "Shelter's free meals changed, check shelters again",
      "Servings were just assigned elsewhere, check what is left",
    ];
    return {
      ok: false,
      reason: reasons[failed] ?? "Booking clashed with another change, try again",
    };
  }
}

/**
 * Volunteer said no, or did not answer: frees the volunteer, the shelter's
 * meals and the donation's servings together. Returns "same" if already done.
 */
export async function releaseAssignment(
  assignment: Assignment,
  to: "DECLINED" | "TIMED_OUT",
  now: Date,
): Promise<"move" | "same" | "refused"> {
  const move = moveAssignment(assignment.status, to);
  if (move !== "move") return move;
  const n = assignment.servings;
  try {
    await db.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Update: {
              TableName: tables.assignments,
              Key: { assignmentId: assignment.assignmentId },
              UpdateExpression: "SET #status = :to, endedAt = :now",
              ConditionExpression: "#status = :from",
              ExpressionAttributeNames: { "#status": "status" },
              ExpressionAttributeValues: {
                ":to": to,
                ":from": assignment.status,
                ":now": now.toISOString(),
              },
            },
          },
          {
            Update: {
              TableName: tables.volunteers,
              Key: { volunteerId: assignment.volunteerId },
              UpdateExpression: "REMOVE currentAssignmentId",
              ConditionExpression: "currentAssignmentId = :a",
              ExpressionAttributeValues: { ":a": assignment.assignmentId },
            },
          },
          {
            Update: {
              TableName: tables.shelters,
              Key: { shelterId: assignment.shelterId },
              UpdateExpression: "SET mealsReserved = mealsReserved - :n",
              ExpressionAttributeValues: { ":n": n },
            },
          },
          {
            Update: {
              TableName: tables.donations,
              Key: { donationId: assignment.donationId },
              UpdateExpression:
                "SET servingsAssigned = servingsAssigned - :n, replanCount = replanCount + :one",
              ExpressionAttributeValues: { ":n": n, ":one": 1 },
            },
          },
        ],
      }),
    );
    return "move";
  } catch (error) {
    if (!(error instanceof TransactionCanceledException)) throw error;
    // Someone else moved it first, so a repeat press lands here.
    const fresh = await getAssignment(assignment.assignmentId);
    return fresh?.status === to ? "same" : "refused";
  }
}

/** Accept, picked up: one conditional step on the assignment. */
export async function stepAssignment(
  assignment: Assignment,
  to: "ACCEPTED" | "PICKED_UP",
  now: Date,
): Promise<"move" | "same" | "refused"> {
  const move = moveAssignment(assignment.status, to);
  if (move !== "move") return move;
  const stamp = to === "ACCEPTED" ? "acceptedAt" : "pickedUpAt";
  try {
    await db.send(
      new UpdateCommand({
        TableName: tables.assignments,
        Key: { assignmentId: assignment.assignmentId },
        UpdateExpression: `SET #status = :to, ${stamp} = :now`,
        ConditionExpression: "#status = :from",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: {
          ":to": to,
          ":from": assignment.status,
          ":now": now.toISOString(),
        },
      }),
    );
    return "move";
  } catch (error) {
    if (!isConditionFailed(error)) throw error;
    const fresh = await getAssignment(assignment.assignmentId);
    return fresh?.status === to ? "same" : "refused";
  }
}

/** Delivered: the trip ends and the volunteer is free again. */
export async function markDelivered(
  assignment: Assignment,
  now: Date,
): Promise<"move" | "same" | "refused"> {
  const move = moveAssignment(assignment.status, "DELIVERED");
  if (move !== "move") return move;
  try {
    await db.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Update: {
              TableName: tables.assignments,
              Key: { assignmentId: assignment.assignmentId },
              UpdateExpression: "SET #status = :to, deliveredAt = :now",
              ConditionExpression: "#status = :from",
              ExpressionAttributeNames: { "#status": "status" },
              ExpressionAttributeValues: {
                ":to": "DELIVERED",
                ":from": "PICKED_UP",
                ":now": now.toISOString(),
              },
            },
          },
          {
            Update: {
              TableName: tables.volunteers,
              Key: { volunteerId: assignment.volunteerId },
              UpdateExpression: "REMOVE currentAssignmentId",
              ConditionExpression: "currentAssignmentId = :a",
              ExpressionAttributeValues: { ":a": assignment.assignmentId },
            },
          },
        ],
      }),
    );
    return "move";
  } catch (error) {
    if (!(error instanceof TransactionCanceledException)) throw error;
    const fresh = await getAssignment(assignment.assignmentId);
    return fresh?.status === "DELIVERED" ? "same" : "refused";
  }
}
