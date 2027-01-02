import type { fhirclient } from "fhirclient/types";
import { resolveProfile, type Profile } from "./profiles";
import { scopesFor } from "./scopes";

export type LaunchPlan =
  | { kind: "authorize"; options: fhirclient.AuthorizeParams }
  | { kind: "refuse"; reason: string }
  | { kind: "no-iss" };

/** Decides what launch.html does. Pure: no network, no redirects. */
export function planLaunch(search: string, profiles: Profile[]): LaunchPlan {
  const params = new URLSearchParams(search);
  const iss = params.get("iss");
  if (!iss) return { kind: "no-iss" };
  const profile = resolveProfile(iss, profiles);
  if (!profile) {
    let host = iss;
    try {
      host = new URL(iss).host;
    } catch {
      /* show the raw value */
    }
    return { kind: "refuse", reason: `This app is not configured to connect to ${host}.` };
  }
  const launch = params.get("launch");
  return {
    kind: "authorize",
    options: {
      iss, // the exact address the EHR or launcher sent, already checked against the allow-list
      clientId: profile.clientId,
      scope: scopesFor(profile, launch ? "ehr" : "standalone", params.get("demo") === "patient-only"),
      redirectUri: "./index.html",
      pkceMode: "required",
      ...(launch ? { launch } : {}),
    },
  };
}

/** The sandbox's own launch settings: a synthetic patient's chart, open in front of a synthetic clinician. */
const CHART = [0, "dbf9798e-4b52-4cd9-a9eb-ec36149c859a", "5067298", "AUTO", 0, 0, 0, "", "", "", "", "", "", "", 0, 1, ""];

/** An EHR launch from that chart, without stopping at the launcher's settings page. */
export function chartLaunchUrl(launchPage: string, iss: string): string {
  const launch = btoa(JSON.stringify(CHART)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${launchPage}?iss=${encodeURIComponent(iss)}&launch=${launch}`;
}

/** The SMART Health IT launcher, pre-filled with this app's launch page. */
export function launcherUrl(launchPage: string): string {
  return `https://launch.smarthealthit.org/?launch_url=${encodeURIComponent(launchPage)}`;
}
