import FHIR from "fhirclient/browser";
import "./style.css";
import { preflight, saveDiscovery } from "./discovery";
import { planLaunch } from "./launch";
import { loadProfiles } from "./profiles";
import { renderNotice } from "./render";

const app = document.getElementById("app") as HTMLElement;
const plan = planLaunch(location.search, loadProfiles(import.meta.env));

if (plan.kind === "authorize") {
  const { options } = plan;
  app.replaceChildren(renderNotice("info", "Checking that this record system can sign you in safely…"));
  preflight(options.iss as string, {
    launch: options.launch ? "ehr" : "standalone",
    scope: options.scope as string,
  }).then((check) => {
    for (const w of check.warnings) console.warn(`SMART discovery: ${w}`);
    if (!check.ok) {
      const host = new URL(options.iss as string).host;
      app.replaceChildren(
        renderNotice(
          "error",
          `${host} is not set up for this app's sign-in. ${check.problems.join(" ")} The launch was stopped before any sign-in.`,
        ),
      );
      return;
    }
    if (check.summary) saveDiscovery(sessionStorage, check.summary);
    app.replaceChildren(renderNotice("info", "Signing in…"));
    return FHIR.oauth2.authorize(options);
  }).catch((e: unknown) => {
    app.replaceChildren(renderNotice("error", `Could not start sign-in: ${String(e)}`));
  });
} else if (plan.kind === "refuse") {
  app.replaceChildren(
    renderNotice("error", `${plan.reason} The launch was stopped before any sign-in.`, { href: "./", text: "Go back" }),
  );
} else {
  app.replaceChildren(
    renderNotice("info", "This page opens from a patient's chart, not directly.", {
      href: "./",
      text: "Start here",
    }),
  );
}
