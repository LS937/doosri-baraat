import { describe, expect, test } from "vitest";
import {
  checkDelivery,
  checkFoodSafety,
  checkPickup,
  deliverBy,
} from "@/lib/domain/safety";

/** A time on the evening of 17 Dec 2026 in India. Hours past 24 are after midnight. */
const ist = (hour: number, minute = 0) =>
  new Date(Date.UTC(2026, 11, 17, hour - 5, minute - 30));

const food = (cookedAt: Date) => ({
  cookedAt: cookedAt.toISOString(),
  keptHot: true,
  servings: 200,
  pickupName: "Banquet hall",
});

describe("food safety", () => {
  test("plan 1: cooked 21:00, hot, now 22:45", () => {
    const result = checkFoodSafety(food(ist(21)), ist(22, 45));
    expect(result).toEqual({
      verdict: "OK",
      safeUntil: ist(25).toISOString(),
      minutesLeft: 135,
    });
    expect(deliverBy(ist(25))).toEqual(ist(24, 30));
  });

  test("plan 2: cooked 18:30, now 23:00 is rejected", () => {
    const result = checkFoodSafety(food(ist(18, 30)), ist(23));
    expect(result).toEqual({
      verdict: "REJECT",
      reason: "Safety window ended at 22:30",
    });
  });

  test("plan 3: food not kept hot is rejected", () => {
    const result = checkFoodSafety({ ...food(ist(21)), keptHot: false }, ist(22));
    expect(result.verdict).toBe("REJECT");
  });

  test("plan 4: a missing cooking time is asked for, not guessed", () => {
    const result = checkFoodSafety({ ...food(ist(21)), cookedAt: null }, ist(22));
    expect(result).toMatchObject({ verdict: "ASK", missing: ["cookedAt"] });
  });

  test("lists every missing fact", () => {
    expect(checkFoodSafety({}, ist(22))).toMatchObject({
      verdict: "ASK",
      missing: ["cookedAt", "keptHot", "servings", "pickupName"],
    });
  });

  test("an unreadable cooking time counts as missing", () => {
    const result = checkFoodSafety(
      { ...food(ist(21)), cookedAt: "nine-ish" },
      ist(22),
    );
    expect(result).toMatchObject({ verdict: "ASK", missing: ["cookedAt"] });
  });

  test("a cooking time in the future is rejected", () => {
    expect(checkFoodSafety(food(ist(23)), ist(22)).verdict).toBe("REJECT");
  });

  test("chilled food goes to a person", () => {
    const result = checkFoodSafety(
      { ...food(ist(21)), keptHot: false, wasChilled: true },
      ist(22),
    );
    expect(result.verdict).toBe("NEEDS_HUMAN");
  });
});

describe("delivery and pickup", () => {
  test("delivery is allowed up to 30 minutes before the end", () => {
    expect(checkDelivery(ist(24, 30), ist(25)).ok).toBe(true);
    expect(checkDelivery(ist(24, 31), ist(25))).toEqual({
      ok: false,
      reason: "Food must arrive by 00:30, arrival is 00:31",
    });
  });

  test("plan 13: pickup after the window is blocked", () => {
    expect(checkPickup(ist(25), ist(25, 1), 10)).toEqual({
      ok: false,
      reason: "Safety window ended at 01:00",
    });
  });

  test("pickup is blocked when the drive would arrive too late", () => {
    expect(checkPickup(ist(25), ist(24, 10), 20).ok).toBe(true);
    expect(checkPickup(ist(25), ist(24, 15), 20).ok).toBe(false);
  });
});
