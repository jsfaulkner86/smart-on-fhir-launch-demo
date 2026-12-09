import { describe, expect, it } from "vitest";
import observations from "./fixtures/observations.json";
import reports from "./fixtures/reports.json";
import { NOT_PROVIDED, toRows, type LabRow } from "./labs";

const obs = observations as fhir4.Observation[];
const reps = reports as fhir4.DiagnosticReport[];
const rows = toRows(obs, reps);
const row = (id: string) => rows.find((r) => r.id === id) as LabRow;
const one = (o: Partial<fhir4.Observation>) =>
  toRows([{ resourceType: "Observation", id: "x", status: "final", code: { text: "T" }, ...o }])[0] as LabRow;

describe("values, units and ranges are shown as sent", () => {
  it("shows a quantity and its unit", () => {
    expect(row("k")).toMatchObject({ value: "4.1", units: "mmol/L" });
  });
  it('says "not provided" for a missing unit or range', () => {
    expect(row("na").units).toBe(NOT_PROVIDED);
    expect(row("na").range).toBe(NOT_PROVIDED);
  });
  it("uses the range text when the lab sends one", () => {
    expect(row("crp").range).toBe("0.0-0.9");
  });
  it("builds the range from low and high when there is no text", () => {
    expect(row("k").range).toBe("3.5–5.1 mmol/L");
  });
  it("keeps a comparator such as <", () => {
    expect(row("crp").value).toBe("<0.5");
  });
  it("shows a string value as is", () => {
    expect(one({ valueString: "Positive for growth" }).value).toBe("Positive for growth");
  });
  it("shows a coded value by its text, else its first display", () => {
    expect(one({ valueCodeableConcept: { text: "Detected", coding: [{ display: "x" }] } }).value).toBe("Detected");
    expect(row("abo").value).toBe("Group A");
  });
  it("shows the reason when there is no value (Review Focus 1)", () => {
    expect(row("cult").value).toBe("Pending");
  });
  it("never shows the word undefined", () => {
    expect(JSON.stringify(toRows([{ resourceType: "Observation", status: "final", code: {} }]))).not.toContain("undefined");
  });
});

describe("result state", () => {
  it.each([
    ["corrected", "corrected"], ["amended", "corrected"],
    ["cancelled", "withdrawn"], ["entered-in-error", "withdrawn"],
    ["preliminary", "preliminary"], ["final", "current"],
  ] as const)("%s → %s", (status, state) => {
    expect(one({ status }).state).toBe(state);
  });
});

describe("flags, test names and panels", () => {
  it("shows the lab's flag and never derives one", () => {
    expect(row("na").flag).toBe("H");
    expect(row("k").flag).toBe("");
  });
  it("picks the LOINC code and the test name", () => {
    expect(row("k")).toMatchObject({ loinc: "2823-3", test: "Potassium" });
    expect(row("na").test).toBe("Sodium [Moles/volume] in Serum or Plasma");
    expect(row("crp").loinc).toBeNull();
  });
  it("names the panel a result belongs to", () => {
    expect(row("k").report).toBe("Basic metabolic panel");
    expect(row("crp").report).toBe("");
  });
  it("sorts newest first, then by panel, then by test", () => {
    expect(rows.map((r) => r.id)).toEqual(["crp", "cult", "k", "na", "abo"]);
  });
});
