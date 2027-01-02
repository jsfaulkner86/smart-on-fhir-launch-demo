import { covered, type DiscoverySummary } from "./discovery";
import type { Identity } from "./identity";
import { NOT_PROVIDED } from "./labs";
import type { RecordedRequest } from "./recorder";

export type Field = { label: string; value: string };
export type StepId = "discovery" | "authorize" | "token" | "identity" | "context" | "fhir";
export type Step = {
  id: StepId;
  /** A question anyone would ask. */
  title: string;
  /** What the specification calls this step. */
  term: string;
  /** The answer in everyday words, built from what this launch sent and received. */
  plain: string;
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
  tokenResponse?: { access_token?: string; expires_in?: number; scope?: string; patient?: string; encounter?: string };
};

const SMART = "https://hl7.org/fhir/smart-app-launch";
const SOURCE = "https://github.com/jsfaulkner86/smart-on-fhir-launch-demo/blob/main/src";

export function mask(secret: string | undefined): string {
  return secret ? `•••••• (${secret.length} characters, hidden)` : NOT_PROVIDED;
}

const list = (scope: string | undefined) => (scope ?? "").split(/\s+/).filter(Boolean);

/**
 * Requested scopes the server did not grant. Launch scopes are left out: servers show those were
 * honored by sending a patient or encounter, which the context step reports.
 */
function notGranted(requested: string[], granted: string[]): string[] {
  const have = new Set(granted);
  return requested.filter((s) => !/^launch(\/|$)/.test(s) && !covered(s, have));
}

const joined = (items: string[]) => 
  items.length > 2 ? `${items.slice(0, -1).join(", ")}, and ${items.at(-1)}` : items.join(" and ");

const KINDS: Record<string, string> = {
  Patient: "basic details",
  Observation: "measurements such as lab results",
  DiagnosticReport: "test reports",
};

function askedFor(requested: string[]): string {
  const data = requested
    .map((s) => /^(?:patient|user|system)\/(\w+|\*)\.([a-z*]+)/.exec(s))
    .filter((m) => m !== null);
  if (data.length === 0) return "The request was not recorded this time.";
  const kinds = joined([...new Set(data.map((m) => KINDS[m[1] as string] ?? "other information"))]);
  const readOnly = data.every((m) => /^(r|s|rs|read)$/.test(m[2] as string));
  return `To read one patient's ${kinds}.${readOnly ? " It did not ask to change anything." : ""}`;
}

function allowed(granted: string[], missing: string[], expiresIn: number | undefined): string {
  if (granted.length === 0) return "The record system did not say, so the app does not assume.";
  if (missing.length > 0) return "Less than it asked for, so it shows what it can and says what is missing.";
  return `Everything it asked for.${expiresIn ? ` The permission runs out after ${Math.round(expiresIn / 60)} minutes.` : ""}`;
}

function who(identity: Identity): string {
  if (identity.status !== "verified") return "Not confirmed, so the app does not say who it is.";
  const kind = identity.fhirUser?.split("/").at(-2);
  const person = { Practitioner: "A member of the care team", PractitionerRole: "A member of the care team", Patient: "The patient", RelatedPerson: "Someone acting for the patient" }[kind ?? ""];
  return person
    ? `${person}. The app confirmed this instead of taking it on trust.`
    : "Someone the record system vouches for, though it did not say who.";
}

function whichPatient(patient: string | undefined, launch: DiscoverySummary["launch"] | undefined): string {
  if (!patient) return "None was selected, so nothing was shown.";
  if (launch === "ehr") return "The one whose chart was open. Nobody had to search for the name again.";
  return launch === "standalone" ? "The one chosen at sign-in." : "The one the record system named.";
}

function whatWasRead(requests: RecordedRequest[]): string {
  const failed = requests.filter((r) => !r.ok).length;
  if (requests.length === 0) return "Nothing was read.";
  if (failed > 0) return `${failed} of ${requests.length} requests failed. The app says so instead of passing off part of the answer as all of it.`;
  if (requests.length === 1) return "It asked for this patient's information once, and that worked.";
  return `It asked for this patient's information ${requests.length} times, and it worked each time.`;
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
      title: "Can this record system sign people in safely?",
      term: "Discovery",
      plain: discovery
        ? "Yes. The app read how this system handles sign-in, and it has the protections the app insists on."
        : "This was not recorded for this visit.",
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
      title: "What did the app ask for?",
      term: "Authorize",
      plain: askedFor(list(session.scope)),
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
      title: "What is it allowed to see?",
      term: "Token",
      plain: allowed(granted, missing, token.expires_in),
      status: token.access_token && granted.length > 0 && missing.length === 0 ? "ok" : "attention",
      fields: [
        f("Access token", mask(token.access_token)),
        // fhirclient estimates expiresAt when the server sends no expires_in; show only what was sent.
        f("Access token expires", token.expires_in && session.expiresAt ? new Date(session.expiresAt * 1000).toISOString() : undefined),
        f("Scopes granted", token.scope),
        f("Not granted as requested", granted.length === 0 ? undefined : missing.join(", ") || "none (launch scopes: see Context)"),
      ],
      why: "The app trades the one-time code and its PKCE verifier for an access token. A server or user can grant less than was asked, so the app checks what it actually received.",
      spec: `${SMART}/app-launch.html#step-5-access-token`,
      source: `${SOURCE}/callback.ts`,
    },
    {
      id: "identity",
      title: "Who is signed in?",
      term: "Identity",
      plain: who(identity),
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
      title: "Which patient is this?",
      term: "Context",
      plain: whichPatient(token.patient, discovery?.launch),
      status: token.patient ? "ok" : "attention",
      fields: [f("Patient", token.patient), f("Encounter", token.encounter)],
      why: "The server sends the selected patient alongside the token, so the app opens on the right chart. An EHR launch can also carry the current encounter.",
      spec: `${SMART}/scopes-and-launch-context.html#launch-context-arrives-with-your-access_token`,
      source: `${SOURCE}/app.ts`,
    },
    {
      id: "fhir",
      title: "What did it read?",
      term: "FHIR reads",
      plain: whatWasRead(requests),
      status: requests.length === 0 ? "not-run" : requests.every((r) => r.ok) ? "ok" : "attention",
      fields: [f("Requests", requests.length === 0 ? "No FHIR requests were made" : String(requests.length))],
      why: "Each request carries the access token, and the server returns only what it allows. Searches come back in pages, so the app follows each next link instead of assuming the first page is everything.",
      spec: "https://hl7.org/fhir/R4/search.html",
      source: `${SOURCE}/fetchAll.ts`,
      requests,
    },
  ];
}
