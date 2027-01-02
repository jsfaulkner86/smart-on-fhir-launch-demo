import FHIR from "fhirclient/browser";
import "./style.css";
import { pageMode } from "./app";
import { checkCallback } from "./callback";
import { renderExample } from "./example";
import { renderFailures } from "./failures";
import { chartLaunchUrl, launcherUrl } from "./launch";
import { loadProfiles } from "./profiles";
import { pendingSecrets, redact } from "./redact";
import { el, renderNotice } from "./render";
import { buildSessionView } from "./session-view";

const app = document.getElementById("app") as HTMLElement;
const base = location.href.split(/[?#]/)[0]?.replace(/[^/]*$/, "") ?? "";
const launchPage = `${base}launch.html`;
const sandbox = loadProfiles(import.meta.env)[0];
/** SMART Health IT launch options for a patient standalone launch (type 3, PKCE on). */
const STANDALONE_SIM = "WzMsIiIsIiIsIkFVVE8iLDAsMCwwLCIiLCIiLCIiLCIiLCIiLCIiLCIiLDAsMSwiIl0";
const standaloneIss = (sandbox?.iss ?? "").replace(/\/fhir$/, `/sim/${STANDALONE_SIM}/fhir`);
const failures = () => renderFailures({ launchPage, resultsPage: `${base}index.html`, standaloneIss });

function button(text: string, href: string, cls = "button"): HTMLAnchorElement {
  const a = el("a", text, cls);
  a.href = href;
  return a;
}

function welcome(): void {
  const intro = el("section", undefined, "welcome");
  const actions = el("p", undefined, "actions");
  actions.append(
    button("Open the app from a chart", chartLaunchUrl(launchPage, sandbox?.iss ?? "")),
    button("Choose a test patient yourself", `${launchPage}?iss=${encodeURIComponent(standaloneIss)}`, "button secondary"),
  );
  intro.append(
    el("h1", "A clinician opens your app from a patient's chart. What has to go right?"),
    el(
      "p",
      "Nobody should have to sign in twice, search for the same patient again, or wonder whether a result is still true. This demo opens from a chart, lands on the right patient, and says plainly what it knows and what it does not.",
      "lead",
    ),
    el("p", "Every patient here is invented. Not for clinical use.", "note"),
    actions,
  );

  const footer = el("footer");
  const standards = el("p", "Built to open standards: SMART App Launch and FHIR R4. ");
  standards.append(button("For developers: start from the SMART launcher", launcherUrl(launchPage), ""));
  const guide = el("p");
  guide.append(
    button("Plain-language guide and code on GitHub", "https://github.com/jsfaulkner86/smart-on-fhir-launch-demo", ""),
    " · ",
    button("The other half: when an AI assistant asks your app", "https://ehr-agent-connector.johnfaulkner.workers.dev", ""),
  );
  footer.append(standards, guide);
  app.replaceChildren(intro, failures(), footer);
}

async function results(): Promise<void> {
  const callback = checkCallback(location.search, sessionStorage);
  if (!callback.ok) {
    history.replaceState(null, "", base); // don't leave the refused code in the address bar or history
    app.replaceChildren(
      renderNotice("error", `${callback.reason} The app stopped before asking for anything.`, { href: base, text: "Go back" }),
    );
    return;
  }
  app.replaceChildren(renderNotice("info", "Loading lab results…"));
  const client = await FHIR.oauth2.ready();
  app.replaceChildren(...(await buildSessionView(client, sessionStorage)));
  document.getElementById("panel-hood")?.append(failures());
}

const mode = pageMode(location.search, sessionStorage);
if (mode === "example") {
  app.replaceChildren(renderExample(base));
} else if (mode === "welcome") {
  sessionStorage.clear(); // drop any unfinished sign-in so the next launch starts clean
  if (location.search) history.replaceState(null, "", base);
  welcome();
} else {
  const secrets = pendingSecrets(location.search, sessionStorage); // read now: sign-in removes the code from the address
  results().catch((e: unknown) => {
    app.replaceChildren(
      renderNotice("error", `Could not load results: ${redact(e instanceof Error ? e.message : String(e), secrets)}`, {
        href: `${base}?reset=1`,
        text: "Start again",
      }),
    );
  });
}
