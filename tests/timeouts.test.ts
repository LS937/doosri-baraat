import { describe, expect, it } from "vitest";
import { byDonation, expiredOffers } from "@/lib/domain/timeouts";
import type { Assignment } from "@/lib/domain/types";

const offer = (id: string, donationId: string, status: Assignment["status"], respondBy: string) =>
  ({ assignmentId: id, donationId, status, respondBy, servings: 50 }) as Assignment;

const now = new Date("2026-12-20T17:40:00Z");

describe("expiredOffers", () => {
  it("picks offers past their reply-by time, including exactly on time", () => {
    const list = [
      offer("late", "d1", "OFFERED", "2026-12-20T17:35:00Z"),
      offer("ontime", "d1", "OFFERED", "2026-12-20T17:40:00Z"),
      offer("waiting", "d1", "OFFERED", "2026-12-20T17:45:00Z"),
    ];
    expect(expiredOffers(list, now).map((a) => a.assignmentId)).toEqual(["late", "ontime"]);
  });

  it("never touches trips that were answered", () => {
    const list = (["ACCEPTED", "DECLINED", "TIMED_OUT", "PICKED_UP"] as const).map((s) =>
      offer(s, "d1", s, "2026-12-20T17:00:00Z"),
    );
    expect(expiredOffers(list, now)).toEqual([]);
  });
});

describe("byDonation", () => {
  it("groups so each donation is re-planned once", () => {
    const groups = byDonation([offer("a", "d1", "OFFERED", ""), offer("b", "d2", "OFFERED", ""), offer("c", "d1", "OFFERED", "")]);
    expect([...groups.keys()]).toEqual(["d1", "d2"]);
    expect(groups.get("d1")?.map((a) => a.assignmentId)).toEqual(["a", "c"]);
  });
});
