import { describe, expect, it } from "vitest";
import { fetchAll } from "./fetchAll";

const obs = (id: string) => ({ resource: { resourceType: "Observation", id, status: "final", code: {} } }) as fhir4.BundleEntry;
const page = (entry: fhir4.BundleEntry[], next?: string): fhir4.Bundle => ({
  resourceType: "Bundle",
  type: "searchset",
  entry,
  link: next ? [{ relation: "next", url: next }] : [],
});

describe("fetchAll (Review Focus 2)", () => {
  const pages: Record<string, fhir4.Bundle> = {
    p1: page([obs("a"), obs("b"), obs("c")], "p2"),
    p2: page([obs("d"), obs("e")], "p3"),
    p3: page([obs("f"), obs("g")]),
  };
  const request = async (url: string) => pages[url] as fhir4.Bundle;

  it("follows every next link", async () => {
    const r = await fetchAll<fhir4.Observation>(request, "p1", "Observation");
    expect(r.resources.map((o) => o.id)).toEqual(["a", "b", "c", "d", "e", "f", "g"]);
    expect(r.truncated).toBe(false);
  });

  it("stops at maxPages and says more exist (I3)", async () => {
    const r = await fetchAll<fhir4.Observation>(request, "p1", "Observation", 2);
    expect(r.resources).toHaveLength(5);
    expect(r.truncated).toBe(true);
  });

  it("stops if the server repeats a page (I3)", async () => {
    let calls = 0;
    const loop = async () => (calls++, page([obs("a")], "p1"));
    const r = await fetchAll<fhir4.Observation>(loop, "p1", "Observation");
    expect(calls).toBe(1);
    expect(r.resources).toHaveLength(1);
  });

  it("keeps only the requested type and reports server warnings (I2)", async () => {
    const mixed = page([
      obs("a"),
      { resource: { resourceType: "Patient", id: "p" } },
      { resource: { resourceType: "OperationOutcome", issue: [{ severity: "warning", code: "incomplete", diagnostics: "Results may be incomplete" }] } },
    ]);
    const r = await fetchAll<fhir4.Observation>(async () => mixed, "p1", "Observation");
    expect(r.resources.map((o) => o.id)).toEqual(["a"]);
    expect(r.issues).toEqual(["Server note: Results may be incomplete"]);
  });
});
