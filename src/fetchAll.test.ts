import { describe, expect, it } from "vitest";
import { fetchAll } from "./fetchAll";

const page = (ids: string[], next?: string): fhir4.Bundle => ({
  resourceType: "Bundle",
  type: "searchset",
  entry: ids.map((id) => ({ resource: { resourceType: "Observation", id, status: "final", code: {} } })),
  link: next ? [{ relation: "next", url: next }] : [],
});

describe("fetchAll (Review Focus 2)", () => {
  const pages: Record<string, fhir4.Bundle> = {
    p1: page(["a", "b", "c"], "p2"),
    p2: page(["d", "e"], "p3"),
    p3: page(["f", "g"]),
  };
  const request = async (url: string) => pages[url] as fhir4.Bundle;

  it("follows every next link", async () => {
    const all = await fetchAll<fhir4.Observation>(request, "p1");
    expect(all.map((o) => o.id)).toEqual(["a", "b", "c", "d", "e", "f", "g"]);
  });

  it("stops at maxPages", async () => {
    const all = await fetchAll<fhir4.Observation>(request, "p1", 2);
    expect(all).toHaveLength(5);
  });
});
