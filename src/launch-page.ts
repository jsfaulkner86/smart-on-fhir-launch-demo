import FHIR from "fhirclient/browser";
import "./style.css";
import { launcherUrl, planLaunch } from "./launch";
import { loadProfiles } from "./profiles";
import { renderNotice } from "./render";

const app = document.getElementById("app") as HTMLElement;
const plan = planLaunch(location.search, loadProfiles(import.meta.env));
const here = location.href.split(/[?#]/)[0] as string;

if (plan.kind === "authorize") {
  app.replaceChildren(renderNotice("info", "Connecting to the FHIR server…"));
  FHIR.oauth2.authorize(plan.options).catch((e: unknown) => {
    app.replaceChildren(renderNotice("error", `Could not start sign-in: ${String(e)}`));
  });
} else if (plan.kind === "refuse") {
  app.replaceChildren(renderNotice("error", `${plan.reason} The launch was stopped before any sign-in.`));
} else {
  app.replaceChildren(
    renderNotice("info", "This page is opened by an EHR or a SMART launcher, not directly.", {
      href: launcherUrl(here),
      text: "Start from the SMART launcher",
    }),
  );
}
