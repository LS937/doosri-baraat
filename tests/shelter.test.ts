import { describe, expect, test } from "vitest";
import { afterReceipt, checkNeed, checkReceived } from "@/lib/domain/shelter";

describe("meals needed tonight", () => {
  test("can be set to any whole number at or above the promised meals", () => {
    expect(checkNeed(120, 110).ok).toBe(true);
    expect(checkNeed(110, 110).ok).toBe(true);
    expect(checkNeed(0, 0).ok).toBe(true);
  });

  test("cannot go below the meals volunteers already promised", () => {
    const check = checkNeed(100, 110);
    expect(check.ok).toBe(false);
    if (!check.ok) expect(check.reason).toContain("110");
  });

  test("refuses negatives, fractions and huge numbers", () => {
    expect(checkNeed(-1, 0).ok).toBe(false);
    expect(checkNeed(10.5, 0).ok).toBe(false);
    expect(checkNeed(5001, 0).ok).toBe(false);
  });
});

describe("plates received", () => {
  test("may be fewer than sent, never more", () => {
    expect(checkReceived(110, 110).ok).toBe(true);
    expect(checkReceived(95, 110).ok).toBe(true);
    expect(checkReceived(0, 110).ok).toBe(true);
    expect(checkReceived(111, 110).ok).toBe(false);
    expect(checkReceived(-1, 110).ok).toBe(false);
  });

  test("the design's story: 120 needed, 110 promised, 110 received leaves 10 needed", () => {
    expect(afterReceipt({ mealsNeeded: 120, mealsReserved: 110 }, 110, 110)).toEqual({
      mealsNeeded: 10,
      mealsReserved: 0,
    });
  });

  test("missing plates stay needed, and need never drops below promised", () => {
    const next = afterReceipt({ mealsNeeded: 120, mealsReserved: 150 - 40 }, 110, 100);
    expect(next).toEqual({ mealsNeeded: 20, mealsReserved: 0 });
    const busy = afterReceipt({ mealsNeeded: 200, mealsReserved: 190 }, 110, 80);
    expect(busy.mealsNeeded).toBeGreaterThanOrEqual(busy.mealsReserved);
  });
});
