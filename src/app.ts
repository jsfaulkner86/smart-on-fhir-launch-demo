import { fetchAll } from "./fetchAll";
import { toRows, type LabRow } from "./labs";

/** The part of a fhirclient Client this app uses, so it can be tested with a stub. */
export type LabClient = {
  patient: { id: string | null };
  request(url: string): Promise<unknown>;
};

function granted(scopes: string, resource: string): boolean {
  return scopes
    .split(/\s+/)
    .some((s) => new RegExp(`^(patient|user)/(${resource}|\\*)\\.(read|rs|r|s|\\*)$`).test(s));
}

/** Reads the patient's lab results, asking only for what the granted scopes allow. */
export async function loadResults(client: LabClient, scopes: string): Promise<{ rows: LabRow[]; notices: string[] }> {
  const notices: string[] = [];
  const id = client.patient.id;
  if (!id) return { rows: [], notices: ["No patient was selected during launch."] };
  if (!granted(scopes, "Observation")) {
    return { rows: [], notices: ["Lab results not permitted by the granted scopes."] };
  }
  const request = (url: string) => client.request(url) as Promise<fhir4.Bundle>;
  const q = `patient=${encodeURIComponent(id)}&category=laboratory&_count=100`;
  const observations = await fetchAll<fhir4.Observation>(request, `Observation?${q}`);
  let reports: fhir4.DiagnosticReport[] = [];
  if (granted(scopes, "DiagnosticReport")) {
    reports = await fetchAll<fhir4.DiagnosticReport>(request, `DiagnosticReport?${q}`);
  } else {
    notices.push("Lab reports not permitted by the granted scopes.");
  }
  return { rows: toRows(observations, reports), notices };
}

/**
 * Which view index.html shows. "results" when the server has just sent the user back, or when a
 * finished sign-in is stored for this tab; otherwise the welcome page (first visit, Start again,
 * or a sign-in that never finished).
 */
export function pageMode(search: string, storage: Pick<Storage, "getItem">): "welcome" | "results" {
  const params = new URLSearchParams(search);
  if (params.has("reset")) return "welcome";
  if (params.has("code") || params.has("error")) return "results";
  try {
    const key = JSON.parse(storage.getItem("SMART_KEY") ?? "null");
    const state = typeof key === "string" ? JSON.parse(storage.getItem(key) ?? "null") : null;
    return state?.tokenResponse?.access_token ? "results" : "welcome";
  } catch {
    return "welcome";
  }
}
