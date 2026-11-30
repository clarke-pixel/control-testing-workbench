import { describe, expect, it } from "vitest";
import { normaliseControlType, normaliseFrequency, normaliseNature, normaliseYesNo, performerType } from "@/lib/rcm/normalise";

describe("RCM normalisation", () => {
  it.each([
    ["Monthly", "Monthly"],
    ["monthly", "Monthly"],
    [" Annually ", "Annual"],
    ["Multiple daily", "Multiple-daily"],
    ["Fortnightly", null],
    ["", null],
  ])("frequency %j → %j", (raw, expected) => {
    expect(normaliseFrequency(raw)).toBe(expected);
  });

  it("parses Y/N values and rejects anything else", () => {
    expect(normaliseYesNo("Y")).toBe(true);
    expect(normaliseYesNo("no")).toBe(false);
    expect(normaliseYesNo("Maybe")).toBeNull();
  });

  it("accepts both 'preventive' and 'preventative'", () => {
    expect(normaliseControlType("Preventative")).toBe("PREVENTIVE");
    expect(normaliseControlType("Preventive")).toBe("PREVENTIVE");
    expect(normaliseControlType("Detective")).toBe("DETECTIVE");
    expect(normaliseControlType("Corrective")).toBeNull();
  });

  it("classifies the performer", () => {
    expect(performerType("In-house")).toBe("IN_HOUSE");
    expect(performerType("Harbour Claims Services Ltd (TPA)")).toBe("THIRD_PARTY");
    expect(normaliseNature("Automated")).toBe("AUTOMATED");
  });
});
