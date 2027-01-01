import FHIR from "fhirclient/browser";
import "./style.css";
import { loadResults, pageMode } from "./app";
import { checkCallback } from "./callback";
import { launcherUrl } from "./launch";
import { loadProfiles } from "./profiles";
import { renderLabTable, renderNotice, renderPatientHeader } from "./render";

const app = document.getElementById("app") as HTMLElement;
const base = location.href.split(/[?#]/)[0]?.replace(/[^/]*$/, "") ?? "";
const launchPage = `${base}launch.html`;
const sandbox = loadProfiles(import.meta.env)[0];
/** SMART Health IT launch options for a patient standalone launch (type 3, PKCE on). */
const STANDALONE_SIM = "WzMsIiIsIiIsIkFVVE8iLDAsMCwwLCIiLCIiLCIiLCIiLCIiLCIiLCIiLDAsMSwiIl0";

function welcome(): void {
  const intro = document.createElement("section");
  intro.className = "welcome";
  const h1 = document.createElement("h1");
  h1.textContent = "SMART on FHIR lab results demo";
  const p = document.createElement("p");
  p.textContent =
    "Signs in to a public test FHIR server with SMART App Launch (PKCE required), then shows a synthetic patient's lab results. No real patient data.";
  const ehr = document.createElement("a");
  ehr.className = "button";
  ehr.href = launcherUrl(launchPage);
  ehr.textContent = "EHR launch (via the SMART launcher)";
  const standalone = document.createElement("a");
  standalone.className = "button secondary";
  const standaloneIss = (sandbox?.iss ?? "").replace(/\/fhir$/, `/sim/${STANDALONE_SIM}/fhir`);
  standalone.href = `${launchPage}?iss=${encodeURIComponent(standaloneIss)}`;
  standalone.textContent = "Standalone launch (pick a test patient)";
  intro.append(h1, p, ehr, " ", standalone);
  app.replaceChildren(intro);
}

async function results(): Promise<void> {
  const callback = checkCallback(location.search, sessionStorage);
  if (!callback.ok) {
    history.replaceState(null, "", base); // don't leave the refused code in the address bar or history
    app.replaceChildren(
      renderNotice("error", `${callback.reason} No token was requested.`, { href: base, text: "Go back" }),
    );
    return;
  }
  app.replaceChildren(renderNotice("info", "Loading lab results…"));
  const client = await FHIR.oauth2.ready();
  const scopes = client.state.tokenResponse?.scope ?? "";
  const [patient, { rows, notices }] = await Promise.all([client.patient.read(), loadResults(client, scopes)]);
  app.replaceChildren(
    renderPatientHeader(patient as fhir4.Patient),
    ...notices.map((n) => renderNotice("info", n)),
    renderLabTable(rows),
  );
}

if (pageMode(location.search, sessionStorage) === "welcome") {
  sessionStorage.clear(); // drop any unfinished sign-in so the next launch starts clean
  if (location.search) history.replaceState(null, "", base);
  welcome();
} else {
  results().catch((e: unknown) => {
    app.replaceChildren(
      renderNotice("error", `Could not load results: ${e instanceof Error ? e.message : String(e)}`, {
        href: `${base}?reset=1`,
        text: "Start again",
      }),
    );
  });
}
