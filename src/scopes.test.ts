import { describe, expect, it } from "vitest";
import { loadProfiles, type Profile } from "./profiles";
import { scopesFor } from "./scopes";

const v2 = loadProfiles({})[0] as Profile;
const v1: Profile = { ...v2, smartVersion: 1 };

describe("scopesFor", () => {
  it("asks for the SMART v2 minimum set on an EHR launch", () => {
    expect(scopesFor(v2, "ehr")).toBe(
      "launch openid fhirUser patient/Patient.r patient/Observation.rs patient/DiagnosticReport.rs",
    );
  });

  it("asks the user to pick a patient on a standalone launch", () => {
    expect(scopesFor(v2, "standalone")).toBe(
      "launch/patient openid fhirUser patient/Patient.r patient/Observation.rs patient/DiagnosticReport.rs",
    );
  });

  it("uses .read scopes for SMART v1 servers", () => {
    expect(scopesFor(v1, "ehr")).toBe(
      "launch openid fhirUser patient/Patient.read patient/Observation.read patient/DiagnosticReport.read",
    );
  });

  it("never asks for offline access or wildcards", () => {
    for (const p of [v1, v2]) for (const l of ["ehr", "standalone"] as const) {
      expect(scopesFor(p, l)).not.toMatch(/offline_access|\*/);
    }
  });

  it("asks for the patient only in the reduced-permissions demo", () => {
    const [sandbox] = loadProfiles({});
    expect(scopesFor(sandbox!, "standalone", true)).toBe("launch/patient openid fhirUser patient/Patient.r");
  });
});
