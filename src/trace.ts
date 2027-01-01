import { covered, type DiscoverySummary } from "./discovery";
import type { Identity } from "./identity";
import { NOT_PROVIDED } from "./labs";
import type { RecordedRequest } from "./recorder";

export type Field = { label: string; value: string };
export type StepId = "discovery" | "authorize" | "token" | "identity" | "context" | "fhir";
export type Step = {
  id: StepId;
  title: string;
  status: "ok" | "attention" | "not-run";
  /** What this launch sent or received. Secrets are already masked. */
  fields: Field[];
  /** How the protocol works. An explanation, not something observed. */
  why: string;
  spec: string;
  source: string;
  requests?: RecordedRequest[];
};
export type Trace = Step[];

/** The parts of fhirclient's stored session the trace reads. Anything else in it is ignored. */
export type Session = {
  serverUrl: string;
  clientId?: string;
  scope?: string;
  redirectUri?: string;
  key?: string;
  codeChallenge?: string;
  expiresAt?: number;
  tokenResponse?: { access_token?: string; scope?: string; patient?: string; encounter?: string };
};

const SMART = "https://hl7.org/fhir/smart-app-launch";
const SOURCE = "https://github.com/jsfaulkner86/smart-on-fhir-launch-demo/blob/main/src";

export function mask(secret: string | undefined): string {
  return secret ? `•••••• (${secret.length} characters, hidden)` : NOT_PROVIDED;
}

const list = (scope: string | undefined) => (scope ?? "").split(/\s+/).filter(Boolean);

/** SMART v1 permissions in v2 form, so both wordings of the same access compare equal. */
function toV2(scope: string): string {
  return scope
    .replace(/^((?:patient|user|system)\/[^.]+)\.read$/, "$1.rs")
    .replace(/^((?:patient|user|system)\/[^.]+)\.write$/, "$1.cud")
    .replace(/^((?:patient|user|system)\/[^.]+)\.\*$/, "$1.cruds");
}

/**
 * Requested scopes the server did not grant. Launch scopes are left out: servers show those were
 * honored by sending a patient or encounter, which the context step reports.
 */
function notGranted(requested: string[], granted: string[]): string[] {
  const have = new Set(granted.map(toV2));
  return requested.filter((s) => !/^launch(\/|$)/.test(s) && !covered(toV2(s), have));
}

/** Turns one launch into six explained steps. Copies named values only, and masks every secret. */
export function buildTrace({
  session,
  discovery,
  identity,
  requests,
}: {
  session: Session;
  discovery: DiscoverySummary | null;
  identity: Identity;
  requests: RecordedRequest[];
}): Trace {
  const f = (label: string, value: string | undefined): Field => ({ label, value: value || NOT_PROVIDED });
  const token = session.tokenResponse ?? {};
  const granted = list(token.scope);
  const missing = notGranted(list(session.scope), granted);
  const launch = discovery && (discovery.launch === "ehr" ? "EHR launch" : "Standalone launch");

  return [
    {
      id: "discovery",
      title: "Discovery",
      status: discovery ? "ok" : "not-run",
      fields: discovery
        ? [
            f("FHIR server", discovery.serverUrl),
            f("Authorize endpoint", discovery.authorizationEndpoint),
            f("Token endpoint", discovery.tokenEndpoint),
            f("PKCE with S256", discovery.s256 ? "supported" : "not advertised"),
            f("Capabilities", discovery.capabilities.join(", ")),
            f("Warnings", discovery.warnings.join(" ") || "none"),
          ]
        : [f("Discovery", "Not recorded for this session")],
      why: "The server publishes its sign-in addresses and features at a well-known address. Reading it first lets the app stop early if the server can't support a safe sign-in.",
      spec: `${SMART}/app-launch.html#step-3-discovery`,
      source: `${SOURCE}/discovery.ts`,
    },
    {
      id: "authorize",
      title: "Authorize",
      status: "ok",
      fields: [
        f("Launch type", launch ?? undefined),
        f("Client ID", session.clientId),
        f("Audience (aud)", session.serverUrl),
        f("Redirect address", session.redirectUri),
        f("Scopes requested", session.scope),
        f("PKCE challenge", session.codeChallenge && `${session.codeChallenge} (S256)`),
        f("State", mask(session.key)),
      ],
      why: "State ties the response to the sign-in this tab started, and aud names the server the token is for. The PKCE challenge means a stolen code is useless without the verifier this tab keeps.",
      spec: `${SMART}/app-launch.html#step-4-authorization-code`,
      source: `${SOURCE}/launch.ts`,
    },
    {
      id: "token",
      title: "Token",
      status: token.access_token && granted.length > 0 && missing.length === 0 ? "ok" : "attention",
      fields: [
        f("Access token", mask(token.access_token)),
        f("Access token expires", session.expiresAt ? new Date(session.expiresAt * 1000).toISOString() : undefined),
        f("Scopes granted", token.scope),
        f("Not granted as requested", granted.length === 0 ? undefined : missing.join(", ") || "none"),
      ],
      why: "The app trades the one-time code and its PKCE verifier for an access token. A server or user can grant less than was asked, so the app checks what it actually received.",
      spec: `${SMART}/app-launch.html#step-5-access-token`,
      source: `${SOURCE}/callback.ts`,
    },
    {
      id: "identity",
      title: "Identity",
      status: identity.status === "verified" ? "ok" : "attention",
      fields:
        identity.status === "verified"
          ? [
              f("ID token", "Signature, issuer, audience and expiry verified"),
              f("Issuer", identity.issuer),
              f("Signed-in user (fhirUser)", identity.fhirUser ?? undefined),
            ]
          : [f("ID token", `Not verified. ${identity.reason}`)],
      why: "The ID token says who signed in, separately from what the app may read. Its contents can't be trusted until the signature is checked against the server's published keys.",
      spec: `${SMART}/scopes-and-launch-context.html#steps-for-using-an-id-token`,
      source: `${SOURCE}/identity.ts`,
    },
    {
      id: "context",
      title: "Context",
      status: token.patient ? "ok" : "attention",
      fields: [f("Patient", token.patient), f("Encounter", token.encounter)],
      why: "The server sends the selected patient alongside the token, so the app opens on the right chart. An EHR launch can also carry the current encounter.",
      spec: `${SMART}/scopes-and-launch-context.html#launch-context-arrives-with-your-access_token`,
      source: `${SOURCE}/app.ts`,
    },
    {
      id: "fhir",
      title: "FHIR reads",
      status: requests.length === 0 ? "not-run" : requests.every((r) => r.ok) ? "ok" : "attention",
      fields: [f("Requests", requests.length === 0 ? "No FHIR requests were made" : String(requests.length))],
      why: "Each request carries the access token, and the server returns only what it allows. Searches come back in pages, so the app follows each next link instead of assuming the first page is everything.",
      spec: "https://hl7.org/fhir/R4/search.html",
      source: `${SOURCE}/fetchAll.ts`,
      requests,
    },
  ];
}
