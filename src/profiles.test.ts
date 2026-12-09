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

  it("adds a vendor profile when both its server and client ID are set", () => {
    const ps = loadProfiles({ VITE_EPIC_ISS: "https://x/api/FHIR/R4", VITE_EPIC_CLIENT_ID: "abc" });
    expect(ps.find((p) => p.id === "epic")).toMatchObject({ iss: "https://x/api/FHIR/R4", clientId: "abc" });
  });

  it("leaves a vendor profile out when only one of the pair is set", () => {
    expect(loadProfiles({ VITE_EPIC_ISS: "https://x/api/FHIR/R4" }).map((p) => p.id)).not.toContain("epic");
    expect(loadProfiles({ VITE_ECW_CLIENT_ID: "abc" }).map((p) => p.id)).not.toContain("ecw");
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

  it("refuses text that is not a URL", () => {
    expect(resolveProfile("not a url", ps)).toBeNull();
  });
});
