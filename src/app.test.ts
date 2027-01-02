import { describe, expect, it } from "vitest";
import { loadResults, pageMode, type LabClient } from "./app";

function stubClient(): LabClient & { urls: string[] } {
  const urls: string[] = [];
  return {
    urls,
    patient: { id: "p1" },
    async request(url: string) {
      urls.push(url);
      const resource = url.startsWith("Observation")
        ? { resourceType: "Observation", id: "o1", status: "final", code: { text: "Potassium" } }
        : { resourceType: "DiagnosticReport", id: "r1", status: "final", code: { text: "Panel" }, result: [{ reference: "Observation/o1" }] };
      return { resourceType: "Bundle", type: "searchset", entry: [{ resource }] };
    },
  };
}

describe("loadResults (Review Focus 3)", () => {
  it("reads reports and links results to their panel when both are granted", async () => {
    const c = stubClient();
    const out = await loadResults(c, "launch openid patient/Observation.rs patient/DiagnosticReport.rs");
    expect(out.notices).toEqual([]);
    expect(out.rows[0]?.report).toBe("Panel");
    expect(c.urls.some((u) => u.startsWith("DiagnosticReport"))).toBe(true);
  });

  it("skips reports and explains why when that scope was not granted", async () => {
    const c = stubClient();
    const out = await loadResults(c, "launch openid patient/Observation.rs");
    expect(out.rows).toHaveLength(1);
    expect(out.notices).toEqual(["This sign-in does not allow lab reports, so panel names are missing."]);
    expect(c.urls.some((u) => u.startsWith("DiagnosticReport"))).toBe(false);
  });

  it("does not request results at all when Observation was not granted", async () => {
    const c = stubClient();
    const out = await loadResults(c, "launch openid");
    expect(out.rows).toEqual([]);
    expect(out.notices).toContain("This sign-in does not allow lab results, so none are shown.");
    expect(c.urls).toEqual([]);
  });

  it("asks only for this patient's laboratory results, newest first", async () => {
    const c = stubClient();
    await loadResults(c, "patient/Observation.read");
    expect(c.urls[0]).toBe("Observation?patient=p1&category=laboratory&_sort=-date&_count=100");
  });

  it("searches lab reports with the LAB category that servers use (I1)", async () => {
    const c = stubClient();
    await loadResults(c, "patient/Observation.rs patient/DiagnosticReport.rs");
    expect(c.urls[1]).toBe("DiagnosticReport?patient=p1&category=LAB&_count=100");
  });

  it.each([
    "patient/Observation.rs?category=http://terminology.hl7.org/CodeSystem/observation-category|laboratory",
    "patient/Observation.cruds",
    "patient/*.rs",
    "user/Observation.read",
    "patient/*.*",
  ])("accepts the valid grant %s (I4)", async (scope) => {
    const out = await loadResults(stubClient(), scope);
    expect(out.rows).toHaveLength(1);
  });

  it.each(["patient/Observation.c", "patient/Observation.r", "patient/Patient.rs", "system/Observation.rs"])(
    "does not search with the grant %s (I4)",
    async (scope) => {
      const out = await loadResults(stubClient(), scope);
      expect(out.rows).toEqual([]);
    },
  );
});

describe("pageMode", () => {
  const store = (entries: Record<string, string>) => ({ getItem: (k: string) => entries[k] ?? null });
  const signedIn = store({ SMART_KEY: '"k1"', k1: JSON.stringify({ tokenResponse: { access_token: "t" } }) });
  const halfway = store({ SMART_KEY: '"k1"', k1: JSON.stringify({ serverUrl: "x" }) });

  it("finishes sign-in when the server sends the user back", () => {
    expect(pageMode("?code=a&state=b", store({}))).toBe("results");
    expect(pageMode("?error=invalid_request&state=b", store({}))).toBe("results");
  });
  it("shows results again on reload once signed in", () => {
    expect(pageMode("", signedIn)).toBe("results");
  });
  it("shows the welcome page after an unfinished sign-in", () => {
    expect(pageMode("", halfway)).toBe("welcome");
    expect(pageMode("", store({ SMART_KEY: "not json" }))).toBe("welcome");
  });
  it("shows the welcome page on a first visit or after Start again", () => {
    expect(pageMode("", store({}))).toBe("welcome");
    expect(pageMode("?reset=1", signedIn)).toBe("welcome");
    expect(pageMode("?example=changed-results", signedIn)).toBe("example");
    expect(pageMode("?example=changed-results&code=a", signedIn)).toBe("results");
    expect(pageMode("?example=other", store({}))).toBe("welcome");
  });
});
