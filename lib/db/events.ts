import { PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { nanoid } from "nanoid";
import { realNow } from "@/lib/domain/clock";
import { db, tables } from "./client";

// Every agent step and every volunteer action is saved here. Pages poll these
// to show the step cards, so they survive a refresh.

export type EventType =
  | "safety"
  | "shelters"
  | "volunteers"
  | "assigned"
  | "refused"
  | "escalated"
  | "planning"
  | "planned"
  | "backup"
  | "accepted"
  | "declined"
  | "picked_up"
  | "pickup_blocked"
  | "delivered"
  | "received"
  | "error";

export type AppEvent = {
  donationId: string;
  /** Real time plus a random part: keeps events in the order they happened. */
  eventKey: string;
  /** The app's time (demo time in demo mode). */
  time: string;
  type: EventType;
  title: string;
  detail?: string;
  data?: Record<string, unknown>;
};

export async function addEvent(
  donationId: string,
  now: Date,
  event: Pick<AppEvent, "type" | "title" | "detail" | "data">,
) {
  await db.send(
    new PutCommand({
      TableName: tables.events,
      Item: {
        donationId,
        eventKey: `${realNow().toISOString()}#${nanoid(6)}`,
        time: now.toISOString(),
        ...event,
      },
    }),
  );
}

export async function listEvents(donationId: string): Promise<AppEvent[]> {
  const { Items = [] } = await db.send(
    new QueryCommand({
      TableName: tables.events,
      KeyConditionExpression: "donationId = :d",
      ExpressionAttributeValues: { ":d": donationId },
    }),
  );
  return Items as AppEvent[];
}
