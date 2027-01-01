import { describe, expect, it } from "vitest";
import type { Identity } from "./identity";
import { buildSessionView, type SessionClient } from "./session-view";

const SERVER = "https://ehr.example/fhir";
const SCOPE = "launch openid fhirUser patient/Patient.r patient/Observation.rs";
const VERIFIED: Identity = { status: "verified", issuer: SERVER, fhirUser: "Practitioner/1" };
const noStorage = { getItem: () => null };

function stubClient(over: { patient?: string | null; scope?: string; fail?: string } = {}): SessionClient {
  const patient = over.patient === undefined ? "p1" : over.patient;
  return {
    patient: { id: patient },
    state: {
      serverUrl: SERVER,
      clientId: "my-app",
      scope: SCOPE,
      tokenResponse: { access_token: "a", id_token: "i", scope: over.scope ?? SCOPE, patient: patient ?? undefined },
    },
    async request(url) {
      if (over.fail && url.startsWith(over.fail)) throw new Error("500 error");
      if (url.startsWith("Patient/")) return { resourceType: "Patient", id: "p1", name: [{ text: "Ada Test" }] };
      const resource = { resourceType: "Observation", id: "o1", status: "final", code: { text: "Potassium" } };
      return { resourceType: "Bundle", type: "searchset", entry: [{ resource }] };
    },
  };
}

async function view(client: SessionClient, identity: Identity = VERIFIED) {
  const root = document.createElement("div");
  root.append(...(await buildSessionView(client, noStorage, async () => identity)));
  const status = (title: string) =>
    [...root.querySelectorAll(".step")].find((s) => s.querySelector("h3")?.textContent?.endsWith(title))?.querySelector(".badge")
      ?.textContent;
  return { root, status };
}

describe("buildSessionView", () => {
  it("shows the patient, then lab results with the steps one tab away", async () => {
    const { root, status } = await view(stubClient());
    expect(root.querySelector("h1")?.textContent).toBe("Ada Test");
    expect(root.querySelector("[aria-selected=true]")?.textContent).toBe("Lab results");
    expect(root.querySelector("#panel-labs table")?.textContent).toContain("Potassium");
    expect(root.querySelectorAll("#panel-hood .step")).toHaveLength(6);
    expect(status("FHIR reads")).toBe("Passed");
    expect(root.querySelectorAll(".request")).toHaveLength(2); // Patient and Observation
  });

  it("keeps the steps when lab results fail to load, without claiming there are none", async () => {
    const { root, status } = await view(stubClient({ fail: "Observation" }));
    expect(root.querySelector("[role=alert]")?.textContent).toContain("500 error");
    expect(root.querySelector("[role=alert] a")?.getAttribute("href")).toBe("?reset=1");
    expect(root.querySelector("h1")?.textContent).toBe("Ada Test");
    expect(status("FHIR reads")).toBe("Needs attention");
    expect(root.textContent).not.toContain("No lab results found");
  });

  it("keeps the steps when the patient fails to load, without showing results for an unnamed patient", async () => {
    const { root, status } = await view(stubClient({ fail: "Patient" }));
    expect(root.querySelector("[role=alert]")?.textContent).toContain("500 error");
    expect(root.querySelector("h1")).toBeNull();
    expect(root.querySelector("table")).toBeNull();
    expect(status("FHIR reads")).toBe("Needs attention");
  });

  it("explains a launch without a patient", async () => {
    const { root, status } = await view(stubClient({ patient: null }));
    expect(root.textContent).toContain("No patient was selected during launch.");
    expect(root.textContent).not.toContain("No lab results found");
    expect(status("Context")).toBe("Needs attention");
    expect(status("FHIR reads")).toBe("Did not run");
  });

  it("does not say a patient has no results when the app was not allowed to look", async () => {
    const { root } = await view(stubClient({ scope: "launch openid fhirUser patient/Patient.r" }));
    expect(root.textContent).toContain("Lab results not permitted by the granted scopes.");
    expect(root.textContent).not.toContain("No lab results found");
  });

  it("still shows lab results when identity is not verified", async () => {
    const { root, status } = await view(stubClient(), { status: "not-verified", reason: "The token has expired." });
    expect(root.querySelector("#panel-labs table")).not.toBeNull();
    expect(status("Identity")).toBe("Needs attention");
  });

  it("checks the ID token against the issuer and keys found in discovery", async () => {
    const summary = { serverUrl: SERVER, launch: "ehr", issuer: "iss", jwksUri: "jwks", s256: true, capabilities: [], warnings: [] };
    const calls: unknown[] = [];
    await buildSessionView(stubClient(), { getItem: () => JSON.stringify(summary) }, async (...args) => {
      calls.push(args);
      return VERIFIED;
    });
    expect(calls).toEqual([["i", { issuer: "iss", clientId: "my-app", jwksUri: "jwks" }]]);
  });
});
