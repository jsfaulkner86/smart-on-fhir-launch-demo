import { describe, expect, it } from "vitest";
import { loadProfiles, resolveProfile } from "./profiles";

describe("loadProfiles", () => {
  it("always includes only the public SMART Health IT sandbox when nothing is configured", () => {
    const ps = loadProfiles({});
    expect(ps.map((p) => p.id)).toEqual(["smart-health-it"]);
    expect(ps[0]).toMatchObject({
      iss: "https://launch.smarthealthit.org/v/r4/fhir",
      clientId: "smart-on-fhir-launch-demo",
      smartVersion: 2,
    });
  });

  const OTHER = { VITE_SYSTEM_1_ISS: "https://x.example/fhir/r4", VITE_SYSTEM_1_CLIENT_ID: "abc" };

  it("adds another record system when both its server and client ID are set", () => {
    expect(loadProfiles(OTHER)[1]).toEqual({
      id: "system-1", label: "Record system 1", iss: "https://x.example/fhir/r4", clientId: "abc", smartVersion: 2, tested: null,
    });
  });

  it("takes an optional name and the older SMART version", () => {
    const ps = loadProfiles({ ...OTHER, VITE_SYSTEM_1_LABEL: "Our test system", VITE_SYSTEM_1_SMART_VERSION: "1" });
    expect(ps[1]).toMatchObject({ label: "Our test system", smartVersion: 1 });
  });

  it("takes several, and a gap in the numbering does not hide the rest", () => {
    const ps = loadProfiles({ ...OTHER, VITE_SYSTEM_3_ISS: "https://y.example/r4", VITE_SYSTEM_3_CLIENT_ID: "def" });
    expect(ps.map((p) => p.id)).toEqual(["smart-health-it", "system-1", "system-3"]);
  });

  it("leaves a record system out when only one of the pair is set", () => {
    expect(loadProfiles({ VITE_SYSTEM_1_ISS: "https://x.example/fhir/r4" })).toHaveLength(1);
    expect(loadProfiles({ VITE_SYSTEM_2_CLIENT_ID: "abc", VITE_SYSTEM_2_ISS: " " })).toHaveLength(1);
  });
});

describe("resolveProfile", () => {
  const ps = loadProfiles({});

  it("matches despite host letter case and one trailing slash (Review Focus 4)", () => {
    expect(resolveProfile("HTTPS://LAUNCH.smarthealthit.org/v/r4/fhir/", ps)?.id).toBe("smart-health-it");
  });

  it("refuses an unknown server", () => {
    expect(resolveProfile("https://evil.example/fhir", ps)).toBeNull();
  });

  it("keeps the path case-sensitive", () => {
    expect(resolveProfile("https://launch.smarthealthit.org/V/R4/FHIR", ps)).toBeNull();
  });

  it("refuses a lookalike host that only starts with the allowed one", () => {
    expect(resolveProfile("https://launch.smarthealthit.org.evil.example/v/r4/fhir", ps)).toBeNull();
  });

  it("accepts the public sandbox's launch-options form: one sim segment before /fhir", () => {
    const iss = "https://launch.smarthealthit.org/v/r4/sim/WzMsIiIsIiIsIkFVVE8iXQ/fhir";
    expect(resolveProfile(iss, ps)?.id).toBe("smart-health-it");
  });

  it("refuses sim paths with extra segments or on other hosts", () => {
    expect(resolveProfile("https://launch.smarthealthit.org/v/r4/sim/a/b/fhir", ps)).toBeNull();
    expect(resolveProfile("https://launch.smarthealthit.org/v/r4/sim//fhir", ps)).toBeNull();
    expect(resolveProfile("https://evil.example/v/r4/sim/abc/fhir", ps)).toBeNull();
    expect(resolveProfile("http://launch.smarthealthit.org/v/r4/sim/abc/fhir", ps)).toBeNull();
  });

  it("does not accept sim paths for other record systems", () => {
    const vs = loadProfiles({ VITE_SYSTEM_1_ISS: "https://x.example/api/fhir", VITE_SYSTEM_1_CLIENT_ID: "abc" });
    expect(resolveProfile("https://x.example/api/sim/abc/fhir", vs)).toBeNull();
    expect(resolveProfile("https://x.example/api/fhir", vs)?.id).toBe("system-1");
  });

  it("refuses text that is not a URL", () => {
    expect(resolveProfile("not a url", ps)).toBeNull();
  });
});
