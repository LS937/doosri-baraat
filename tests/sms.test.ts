import { afterEach, describe, expect, it, vi } from "vitest";
import { isPhoneNumber, offerMessage, sendOfferSms } from "@/lib/notify/sms";

const offer = {
  volunteerName: "Dev",
  servings: 110,
  shelterName: "Night shelter, Sector 19",
  respondBy: new Date("2026-12-20T17:35:00Z"), // 23:05 IST
  token: "abc123",
};

describe("offerMessage", () => {
  it("names the trip, the reply time and the link", () => {
    const text = offerMessage(offer, "https://example.app/");
    expect(text).toContain("Dev, can you take 110 plates to Night shelter, Sector 19?");
    expect(text).toContain("23:05");
    expect(text).toContain("https://example.app/v/abc123");
    expect(text.startsWith("Doosri Baraat: Dev,")).toBe(true);
  });

  it("stays within two SMS parts and plain ASCII", () => {
    const text = offerMessage({ ...offer, token: "x".repeat(24) }, "https://main.d1abcdefgh12.amplifyapp.com");
    expect(text.length).toBeLessThanOrEqual(306);
    expect(/^[\x20-\x7E]*$/.test(text)).toBe(true);
  });
});

describe("isPhoneNumber", () => {
  it("accepts E.164 only", () => {
    expect(isPhoneNumber("+919814052731")).toBe(true);
    expect(isPhoneNumber("9814052731")).toBe(false);
    expect(isPhoneNumber("+91 98140")).toBe(false);
  });
});

describe("sendOfferSms", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("sends nothing unless SMS_ENABLED is true", async () => {
    vi.stubEnv("SMS_ENABLED", "false");
    vi.stubEnv("DEMO_PHONE", "+919814052731");
    const allow = vi.fn(async () => true);
    expect(await sendOfferSms(offer, allow)).toEqual({ sent: false, reason: "off" });
    expect(allow).not.toHaveBeenCalled();
  });

  it("sends nothing without a valid DEMO_PHONE", async () => {
    vi.stubEnv("SMS_ENABLED", "true");
    vi.stubEnv("DEMO_PHONE", "");
    expect(await sendOfferSms(offer, async () => true)).toEqual({ sent: false, reason: "no-phone" });
  });

  it("respects the daily cap", async () => {
    vi.stubEnv("SMS_ENABLED", "true");
    vi.stubEnv("DEMO_PHONE", "+919814052731");
    expect(await sendOfferSms(offer, async () => false)).toEqual({ sent: false, reason: "limit" });
  });
});
