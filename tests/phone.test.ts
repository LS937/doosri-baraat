import { describe, expect, it } from "vitest";
import { DEMO_COORDINATOR_PHONE, maskPhone } from "@/lib/ui/phone";

describe("maskPhone", () => {
  it("keeps the country code, 2 leading and 3 trailing digits", () => {
    expect(maskPhone("+919814052731")).toBe("+91 98••• ••731");
    expect(maskPhone("98140 52731")).toBe("+91 98••• ••731");
  });

  it("never shows the full number", () => {
    const shown = maskPhone(DEMO_COORDINATOR_PHONE);
    expect(shown).not.toContain("9814052731");
    expect(shown.replace(/\D/g, "")).toHaveLength(7); // 91 + 2 + 3
  });

  it("hides short or broken numbers completely", () => {
    expect(maskPhone("12")).toBe("+91 ••••• •••••");
  });
});
