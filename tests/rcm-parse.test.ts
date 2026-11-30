import { describe, expect, it } from "vitest";
import { diffControls, parseRcm } from "@/lib/rcm/parse";
import { fixture } from "./helpers";

describe("parseRcm", () => {
  it("parses the sample RCM: 7 controls, 8 risks, repeated rows linked", async () => {
    const r = await parseRcm(fixture("rcm/sample-rcm.xlsx"));
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    expect(r.controls.map((c) => c.controlRef)).toEqual(["FIN-01", "FIN-02", "INV-01", "ACT-01", "SOX-01", "CLM-01", "UW-01"]);
    expect(r.risks).toHaveLength(8);
    expect(r.controls.find((c) => c.controlRef === "UW-01")).toMatchObject({ frequency: "Weekly", riskRefs: ["R-08"] });
    const fin02 = r.controls.find((c) => c.controlRef === "FIN-02")!;
    expect(fin02.riskRefs).toEqual(["R-02", "R-03"]);
    expect(fin02.sourceRows).toEqual([3, 4]);
    expect(fin02.frequency).toBe("Monthly");
    expect(fin02.performerType).toBe("THIRD_PARTY");
    expect(r.controls.find((c) => c.controlRef === "SOX-01")).toMatchObject({ nature: "AUTOMATED", controlType: "PREVENTIVE", itgcReliance: true });
  });

  it("reports every problem in the invalid RCM row by row and returns no data", async () => {
    const r = await parseRcm(fixture("rcm/sample-rcm-invalid.xlsx"));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    const byRow = r.errors.map((e) => [e.row, e.column, e.message] as const);
    expect(byRow).toEqual(
      expect.arrayContaining([
        [2, "Control Owner", "Control Owner is required."],
        [5, "Frequency", expect.stringContaining('"Fortnightly" is not a recognised frequency')],
        [6, "Key Control (Y/N)", '"Maybe" must be Y or N.'],
        [10, "Control ID", expect.stringContaining("Duplicate Control ID SOX-01: differs from row 7 in Control Description")],
      ]),
    );
    expect(r.errors).toHaveLength(4);
    expect("controls" in r).toBe(false);
  });

  it("rejects a file that is not a workbook", async () => {
    const r = await parseRcm(new TextEncoder().encode("not a workbook"));
    expect(r).toEqual({ ok: false, errors: [{ row: 0, message: expect.stringContaining("could not be read") }] });
  });
});

describe("diffControls", () => {
  it("finds added, removed and changed controls between v1 and v2", async () => {
    const v1 = await parseRcm(fixture("rcm/sample-rcm.xlsx"));
    const v2 = await parseRcm(fixture("rcm/sample-rcm-v2.xlsx"));
    if (!v1.ok || !v2.ok) throw new Error("fixtures should parse");
    const d = diffControls(v1.controls as never, v2.controls as never);
    expect(d.added).toEqual(["INV-02"]);
    expect(d.removed).toEqual(["ACT-01"]);
    expect(d.changed).toHaveLength(1);
    expect(d.changed[0].controlRef).toBe("FIN-01");
    expect(d.changed[0].fields.map((f) => f.field)).toEqual(["Control Description"]);
    expect(d.unchanged).toEqual(["CLM-01", "FIN-02", "INV-01", "SOX-01", "UW-01"]);
  });
});

import { wordDiff } from "@/lib/text/word-diff";
describe("wordDiff", () => {
  it("isolates the changed words", () => {
    const parts = wordDiff("items over £10,000 are investigated", "items over £5,000 are investigated");
    expect(parts.filter((p) => p.kind !== "same")).toEqual([
      { kind: "removed", text: "£10,000" },
      { kind: "added", text: "£5,000" },
    ]);
  });
});
