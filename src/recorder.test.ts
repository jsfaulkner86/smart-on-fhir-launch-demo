import { describe, expect, it } from "vitest";
import { record } from "./recorder";

/** A clock that moves on 5 ms each time it is read. */
const clock = () => {
  let t = 0;
  return () => (t += 5);
};

describe("record", () => {
  it("passes the response through and logs the request", async () => {
    const bundle = { resourceType: "Bundle", entry: [{}, {}] };
    const r = record(async () => bundle, clock());
    expect(await r.request("Observation?patient=1")).toBe(bundle);
    expect(r.log).toEqual([
      { path: "Observation?patient=1", ms: 5, ok: true, resourceType: "Bundle", count: 2, body: bundle },
    ]);
  });

  it("gives an empty search a count of 0 and a single resource no count", async () => {
    const r = record(async (url) => ({ resourceType: url.startsWith("Patient/") ? "Patient" : "Bundle" }), clock());
    await r.request("Patient/1");
    await r.request("Observation");
    expect(r.log.map((e) => e.count)).toEqual([undefined, 0]);
  });

  it("logs a failure and rethrows the same error", async () => {
    const error = new Error("500 error");
    const r = record(async () => Promise.reject(error), clock());
    await expect(r.request("Patient/1")).rejects.toBe(error);
    expect(r.log).toEqual([{ path: "Patient/1", ms: 5, ok: false, error: "500 error" }]);
  });

  it("keeps call order when a later request finishes first", async () => {
    const waiting: Record<string, (v: unknown) => void> = {};
    const r = record((url) => new Promise((resolve) => (waiting[url] = resolve)));
    const both = [r.request("first"), r.request("https://ehr.example/fhir?page=2")];
    waiting["https://ehr.example/fhir?page=2"]?.({});
    waiting.first?.({});
    await Promise.all(both);
    expect(r.log.map((e) => e.path)).toEqual(["first", "https://ehr.example/fhir?page=2"]);
  });
});
