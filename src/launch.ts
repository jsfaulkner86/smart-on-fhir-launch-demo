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

/** The SMART Health IT launcher, pre-filled with this app's launch page. */
export function launcherUrl(launchPage: string): string {
  return `https://launch.smarthealthit.org/?launch_url=${encodeURIComponent(launchPage)}`;
}
