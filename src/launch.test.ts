import { describe, expect, it } from "vitest";
import { planLaunch } from "./launch";
import { loadProfiles } from "./profiles";

const ps = loadProfiles({});
const ISS = "https://launch.smarthealthit.org/v/r4/fhir";

describe("planLaunch", () => {
  it("starts an EHR launch with PKCE required and EHR scopes", () => {
    const plan = planLaunch(`?iss=${encodeURIComponent(ISS)}&launch=abc`, ps);
    expect(plan.kind).toBe("authorize");
    if (plan.kind !== "authorize") return;
    expect(plan.options).toMatchObject({
      iss: ISS,
      clientId: "smart-on-fhir-launch-demo",
      pkceMode: "required",
      redirectUri: "./index.html",
    });
    expect(plan.options.scope).toMatch(/^launch /);
  });

  it("starts a standalone launch when there is no launch parameter", () => {
    const plan = planLaunch(`?iss=${encodeURIComponent(ISS)}`, ps);
    expect(plan.kind === "authorize" && plan.options.scope).toMatch(/^launch\/patient /);
  });

  it("signs in against the exact sandbox address it was launched from", () => {
    const iss = "https://launch.smarthealthit.org/v/r4/sim/WzMsIiJd/fhir";
    const plan = planLaunch(`?iss=${encodeURIComponent(iss)}&launch=abc`, ps);
    expect(plan.kind === "authorize" && plan.options.iss).toBe(iss);
  });

  it("refuses an unknown server and names it", () => {
    const plan = planLaunch("?iss=https://evil.example/fhir&launch=abc", ps);
    expect(plan).toMatchObject({ kind: "refuse" });
    expect(plan.kind === "refuse" && plan.reason).toContain("evil.example");
  });

  it("asks the user to start from the launcher when opened with no iss (Review Focus 5)", () => {
    expect(planLaunch("", ps)).toEqual({ kind: "no-iss" });
  });
});
