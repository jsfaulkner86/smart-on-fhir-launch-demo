import type { Profile } from "./profiles";

/**
 * The minimum scopes for reading a patient's lab results (reference architecture, ADR-0004).
 * No offline_access: the demo never keeps access after the browser session ends.
 * `patientOnly` leaves out lab results, for the reduced-permissions demo.
 */
export function scopesFor(profile: Profile, launch: "ehr" | "standalone", patientOnly = false): string {
  const context = launch === "ehr" ? "launch" : "launch/patient";
  const [read, search] = profile.smartVersion === 2 ? ["r", "rs"] : ["read", "read"];
  return [
    context,
    "openid",
    "fhirUser",
    `patient/Patient.${read}`,
    ...(patientOnly ? [] : [`patient/Observation.${search}`, `patient/DiagnosticReport.${search}`]),
  ].join(" ");
}
