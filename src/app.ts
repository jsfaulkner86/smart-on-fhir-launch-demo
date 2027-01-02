import { fetchAll } from "./fetchAll";
import { toRows, type LabRow } from "./labs";

/** The part of a fhirclient Client this app uses, so it can be tested with a stub. */
export type LabClient = {
  patient: { id: string | null };
  request(url: string): Promise<unknown>;
};

/**
 * True when a granted scope lets the app search `resource`: SMART v1 `.read` or `.*`, or any SMART v2
 * permission set that includes search (`s`), with or without a granular `?category=...` filter.
 */
export function canSearch(scopes: string, resource: string): boolean {
  return scopes.split(/\s+/).some((scope) => {
    const m = /^(patient|user)\/([A-Za-z]+|\*)\.([a-z*]+)(\?.*)?$/.exec(scope);
    if (!m || (m[2] !== resource && m[2] !== "*")) return false;
    const perms = m[3] as string;
    return perms === "read" || perms === "*" || (/^c?r?u?d?s?$/.test(perms) && perms.includes("s"));
  });
}

/** Reads the patient's lab results, asking only for what the granted scopes allow. */
export async function loadResults(client: LabClient, scopes: string): Promise<{ rows: LabRow[]; notices: string[] }> {
  const notices: string[] = [];
  const id = client.patient.id;
  if (!id) return { rows: [], notices: ["No patient was selected during launch."] };
  if (!canSearch(scopes, "Observation")) {
    return { rows: [], notices: ["This sign-in does not allow lab results, so none are shown."] };
  }
  const request = (url: string) => client.request(url) as Promise<fhir4.Bundle>;
  const patient = `patient=${encodeURIComponent(id)}`;
  // Observation and DiagnosticReport use different category systems: "laboratory" vs v2 table 0074 "LAB".
  const obs = await fetchAll<fhir4.Observation>(
    request,
    `Observation?${patient}&category=laboratory&_sort=-date&_count=100`,
    "Observation",
  );
  notices.push(...obs.issues);
  if (obs.truncated) notices.push("Showing the most recent results only: more exist than this demo loads.");
  let reports: fhir4.DiagnosticReport[] = [];
  if (canSearch(scopes, "DiagnosticReport")) {
    const dr = await fetchAll<fhir4.DiagnosticReport>(
      request,
      `DiagnosticReport?${patient}&category=LAB&_count=100`,
      "DiagnosticReport",
    );
    reports = dr.resources;
    notices.push(...dr.issues);
  } else {
    notices.push("This sign-in does not allow lab reports, so panel names are missing.");
  }
  return { rows: toRows(obs.resources, reports), notices };
}

/**
 * Which view index.html shows. "results" when the server has just sent the user back, or when a
 * finished sign-in is stored for this tab; otherwise the welcome page (first visit, Start again,
 * or a sign-in that never finished). "example" shows made-up results, and leaves any sign-in alone.
 */
export function pageMode(search: string, storage: Pick<Storage, "getItem">): "welcome" | "results" | "example" {
  const params = new URLSearchParams(search);
  if (params.has("reset")) return "welcome";
  if (params.has("code") || params.has("error")) return "results";
  if (params.get("example") === "changed-results") return "example";
  try {
    const key = JSON.parse(storage.getItem("SMART_KEY") ?? "null");
    const state = typeof key === "string" ? JSON.parse(storage.getItem(key) ?? "null") : null;
    return state?.tokenResponse?.access_token ? "results" : "welcome";
  } catch {
    return "welcome";
  }
}
