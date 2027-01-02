import { describe, expect, it } from "vitest";
import type { DiscoverySummary } from "./discovery";
import { buildTrace, mask, type Session, type StepId } from "./trace";

const SERVER = "https://ehr.example/fhir";
const SESSION: Session = {
  serverUrl: SERVER,
  clientId: "my-app",
  scope: "launch openid fhirUser patient/Patient.r patient/Observation.rs",
  redirectUri: "https://app.example/index.html",
  key: "state-1",
  codeChallenge: "challenge-1",
  expiresAt: 1_798_773_594,
  tokenResponse: {
    access_token: "abc",
    expires_in: 3600,
    scope: "launch openid fhirUser patient/Patient.r patient/Observation.rs",
    patient: "p1",
    encounter: "e1",
  },
};
const DISCOVERY: DiscoverySummary = {
  serverUrl: SERVER,
  launch: "ehr",
  authorizationEndpoint: "https://ehr.example/authorize",
  tokenEndpoint: "https://ehr.example/token",
  issuer: SERVER,
  s256: true,
  capabilities: ["launch-ehr"],
  warnings: [],
};
const INPUT: Parameters<typeof buildTrace>[0] = {
  session: SESSION,
  discovery: DISCOVERY,
  identity: { status: "verified", issuer: SERVER, fhirUser: "Practitioner/1" },
  requests: [{ path: "Patient/p1", ms: 10, ok: true, resourceType: "Patient", body: { resourceType: "Patient" } }],
};

const step = (input: typeof INPUT, id: StepId) => {
  const found = buildTrace(input).find((s) => s.id === id);
  if (!found) throw new Error(`no step ${id}`);
  return found;
};
const field = (s: ReturnType<typeof step>, label: string) => s.fields.find((f) => f.label === label)?.value;
const granting = (scope: string | undefined) => ({
  ...INPUT,
  session: { ...SESSION, tokenResponse: { ...SESSION.tokenResponse, scope } },
});

describe("mask", () => {
  it("hides the value and shows only its length", () => {
    expect(mask("SECRET")).toBe("•••••• (6 characters, hidden)");
  });
  it("says when there is no value", () => {
    expect(mask(undefined)).toBe("not provided");
  });
});

describe("buildTrace", () => {
  it("has the six steps in launch order, all passed for a good launch", () => {
    const trace = buildTrace(INPUT);
    expect(trace.map((s) => s.id)).toEqual(["discovery", "authorize", "token", "identity", "context", "fhir"]);
    expect(trace.map((s) => s.status)).toEqual(["ok", "ok", "ok", "ok", "ok", "ok"]);
  });

  const plain = (input: typeof INPUT, id: StepId) => step(input, id).plain;
  const withToken = (change: object) => ({ ...INPUT, session: { ...SESSION, tokenResponse: { ...SESSION.tokenResponse, ...change } } });

  it("answers six plain questions, with no technical terms", () => {
    const cases = [INPUT, { ...INPUT, discovery: null }, { ...INPUT, requests: [] }, granting(undefined), granting("openid patient/Patient.r"),
      { ...INPUT, identity: { status: "not-verified" as const, reason: "x" } }, withToken({ patient: undefined, expires_in: undefined })];
    for (const input of cases) {
      const trace = buildTrace(input);
      expect(trace.every((s) => s.title.endsWith("?"))).toBe(true);
      for (const s of trace) expect(`${s.title} ${s.plain}`).not.toMatch(/token|scope|FHIR|SMART|PKCE|OAuth|server|launch|endpoint|undefined|patient\//i);
    }
  });
  it("says what was asked for, from the request itself", () => {
    expect(plain(INPUT, "authorize")).toBe("To read one patient's basic details and measurements such as lab results. It did not ask to change anything.");
    const basic = { ...INPUT, session: { ...SESSION, scope: "launch openid patient/Patient.r" } };
    expect(plain(basic, "authorize")).toBe("To read one patient's basic details. It did not ask to change anything.");
    const writes = { ...INPUT, session: { ...SESSION, scope: "patient/Observation.cruds" } };
    expect(plain(writes, "authorize")).not.toContain("did not ask to change");
  });
  it("says what it may see, and never claims more than it was told", () => {
    expect(plain(INPUT, "token")).toBe("Everything it asked for. The permission runs out after 60 minutes.");
    expect(plain(withToken({ expires_in: undefined }), "token")).toBe("Everything it asked for.");
    expect(plain(granting("openid fhirUser patient/Patient.r"), "token")).toBe("Less than it asked for, so it shows what it can and says what is missing.");
    expect(plain(granting(undefined), "token")).toBe("The record system did not say, so the app does not assume.");
  });
  it("says who signed in only when that was confirmed", () => {
    const as = (fhirUser: string | null) => plain({ ...INPUT, identity: { status: "verified", issuer: SERVER, fhirUser } }, "identity");
    expect(as("Practitioner/1")).toBe("A member of the care team. The app confirmed this instead of taking it on trust.");
    expect(as("https://ehr.example/fhir/Patient/1")).toBe("The patient. The app confirmed this instead of taking it on trust.");
    expect(as(null)).toBe("Someone the record system vouches for, though it did not say who.");
    expect(plain({ ...INPUT, identity: { status: "not-verified", reason: "x" } }, "identity")).toBe("Not confirmed, so the app does not say who it is.");
  });
  it("says how the patient was chosen", () => {
    expect(plain(INPUT, "context")).toBe("The one whose chart was open. Nobody had to search for the name again.");
    expect(plain({ ...INPUT, discovery: { ...DISCOVERY, launch: "standalone" } }, "context")).toBe("The one chosen at sign-in.");
    expect(plain({ ...INPUT, discovery: null }, "context")).toBe("The one the record system named.");
    expect(plain(withToken({ patient: undefined }), "context")).toBe("None was selected, so nothing was shown.");
  });
  it("counts what was read, and admits failures", () => {
    expect(plain(INPUT, "fhir")).toBe("It asked for this patient's information once, and that worked.");
    const two = [...INPUT.requests, { path: "Observation", ms: 1, ok: true }];
    expect(plain({ ...INPUT, requests: two }, "fhir")).toBe("It asked for this patient's information 2 times, and it worked each time.");
    expect(plain({ ...INPUT, requests: [...two, { path: "x", ms: 1, ok: false }] }, "fhir")).toBe("1 of 3 requests failed. The app says so instead of passing off part of the answer as all of it.");
    expect(plain({ ...INPUT, requests: [] }, "fhir")).toBe("Nothing was read.");
  });

  it("never carries a secret", () => {
    const session = {
      ...SESSION,
      key: "STATE-SECRET",
      codeVerifier: "VERIFIER-SECRET",
      tokenResponse: {
        ...SESSION.tokenResponse,
        access_token: "ACCESS-SECRET",
        id_token: "ID-SECRET",
        refresh_token: "REFRESH-SECRET",
      },
    };
    expect(JSON.stringify(buildTrace({ ...INPUT, session }))).not.toMatch(/SECRET/);
  });

  it("shows what was sent to the authorize endpoint", () => {
    const s = step(INPUT, "authorize");
    expect(field(s, "Launch type")).toBe("EHR launch");
    expect(field(s, "Audience (aud)")).toBe(SERVER);
    expect(field(s, "Redirect address")).toBe("https://app.example/index.html");
    expect(field(s, "PKCE challenge")).toBe("challenge-1 (S256)");
    expect(field(s, "State")).toBe("•••••• (7 characters, hidden)");
  });

  it("says when discovery was not recorded", () => {
    const s = step({ ...INPUT, discovery: null }, "discovery");
    expect(s.status).toBe("not-run");
    expect(s.fields.map((f) => f.value)).toEqual(["Not recorded for this session"]);
    expect(field(step({ ...INPUT, discovery: null }, "authorize"), "Launch type")).toBe("not provided");
  });

  it("shows discovery warnings without failing the step", () => {
    const s = step({ ...INPUT, discovery: { ...DISCOVERY, warnings: ["scopes_supported is partial."] } }, "discovery");
    expect(field(s, "Warnings")).toBe("scopes_supported is partial.");
    expect(s.status).toBe("ok");
  });

  it.each([
    "openid fhirUser patient/*.rs", // v2 wildcard
    "openid fhirUser patient/Patient.read patient/Observation.read", // v1 wording of the same access
    "openid fhirUser patient/*.*",
  ])("counts %s as granting everything requested", (scope) => {
    const s = step(granting(scope), "token");
    expect(field(s, "Not granted as requested")).toBe("none (launch scopes: see Context)");
    expect(s.status).toBe("ok");
  });

  it("lists a scope the server did not grant", () => {
    const s = step(granting("launch openid fhirUser patient/Patient.r"), "token");
    expect(field(s, "Not granted as requested")).toBe("patient/Observation.rs");
    expect(s.status).toBe("attention");
  });

  it("does not guess when the server omits the granted scopes", () => {
    const s = step(granting(undefined), "token");
    expect(field(s, "Scopes granted")).toBe("not provided");
    expect(field(s, "Not granted as requested")).toBe("not provided");
    expect(s.status).toBe("attention");
  });

  it("shows the expiry as a UTC time", () => {
    expect(field(step(INPUT, "token"), "Access token expires")).toBe("2027-01-01T03:19:54.000Z");
  });

  it("does not show an expiry the server never sent", () => {
    const tokenResponse = { ...SESSION.tokenResponse, expires_in: undefined }; // fhirclient still guesses expiresAt
    expect(field(step({ ...INPUT, session: { ...SESSION, tokenResponse } }, "token"), "Access token expires")).toBe("not provided");
  });

  it("shows no identity claims when the token is not verified", () => {
    const s = step({ ...INPUT, identity: { status: "not-verified", reason: "The token has expired." } }, "identity");
    expect(s.status).toBe("attention");
    expect(s.fields).toEqual([{ label: "ID token", value: "Not verified. The token has expired." }]);
  });

  it("says when there is no encounter or patient in context", () => {
    const s = step({ ...INPUT, session: { ...SESSION, tokenResponse: { patient: "p1" } } }, "context");
    expect(field(s, "Encounter")).toBe("not provided");
    expect(s.status).toBe("ok");
    expect(step({ ...INPUT, session: { ...SESSION, tokenResponse: {} } }, "context").status).toBe("attention");
  });

  it("flags a failed FHIR read, and says when none ran", () => {
    const failed = { path: "Observation", ms: 1, ok: false, error: "500" };
    expect(step({ ...INPUT, requests: [...INPUT.requests, failed] }, "fhir").status).toBe("attention");
    expect(step({ ...INPUT, requests: [] }, "fhir").status).toBe("not-run");
  });
});
