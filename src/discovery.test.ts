import { describe, expect, it } from "vitest";
import { checkDiscovery, preflight, readDiscovery, saveDiscovery, type DiscoverySummary } from "./discovery";

const ISS = "https://launch.smarthealthit.org/v/r4/fhir";
const SCOPE = "launch openid fhirUser patient/Patient.r patient/Observation.rs patient/DiagnosticReport.rs";

/** A discovery document that passes every check for an EHR launch. */
function goodConfig(): Record<string, unknown> {
  return {
    authorization_endpoint: "https://auth.example/authorize",
    token_endpoint: "https://auth.example/token",
    code_challenge_methods_supported: ["S256"],
    capabilities: ["launch-ehr", "launch-standalone", "client-public", "context-ehr-patient"],
    scopes_supported: SCOPE.split(" "),
  };
}

const ehr = { launch: "ehr" as const, scope: SCOPE };

describe("checkDiscovery", () => {
  it("passes a complete document", () => {
    expect(checkDiscovery(goodConfig(), ehr)).toEqual({ ok: true, problems: [], warnings: [] });
  });

  it("refuses a document that is not a JSON object", () => {
    const r = checkDiscovery(["not", "an", "object"], ehr);
    expect(r.ok).toBe(false);
    expect(r.problems.join(" ")).toMatch(/not a JSON object/);
  });

  it("refuses when the authorize or token endpoint is missing", () => {
    const c = goodConfig();
    delete c.authorization_endpoint;
    delete c.token_endpoint;
    const r = checkDiscovery(c, ehr);
    expect(r.ok).toBe(false);
    expect(r.problems.join(" ")).toMatch(/authorization_endpoint/);
    expect(r.problems.join(" ")).toMatch(/token_endpoint/);
  });

  it("refuses when PKCE S256 is not advertised (the app requires PKCE)", () => {
    const r = checkDiscovery({ ...goodConfig(), code_challenge_methods_supported: ["plain"] }, ehr);
    expect(r.ok).toBe(false);
    expect(r.problems.join(" ")).toMatch(/S256/);
  });

  it("refuses when code_challenge_methods_supported is absent", () => {
    const c = goodConfig();
    delete c.code_challenge_methods_supported;
    expect(checkDiscovery(c, ehr).ok).toBe(false);
  });

  it("refuses an EHR launch when the server does not advertise launch-ehr", () => {
    const r = checkDiscovery({ ...goodConfig(), capabilities: ["launch-standalone", "client-public"] }, ehr);
    expect(r.ok).toBe(false);
    expect(r.problems.join(" ")).toMatch(/launch-ehr/);
  });

  it("refuses a standalone launch when the server does not advertise launch-standalone", () => {
    const r = checkDiscovery(
      { ...goodConfig(), capabilities: ["launch-ehr", "client-public"] },
      { launch: "standalone", scope: SCOPE.replace(/^launch /, "launch/patient ") },
    );
    expect(r.ok).toBe(false);
    expect(r.problems.join(" ")).toMatch(/launch-standalone/);
  });

  it("refuses when the server does not accept public clients", () => {
    const r = checkDiscovery({ ...goodConfig(), capabilities: ["launch-ehr"] }, ehr);
    expect(r.ok).toBe(false);
    expect(r.problems.join(" ")).toMatch(/client-public/);
  });

  it("only warns about scopes the server does not list, since scopes_supported is optional and often partial", () => {
    const r = checkDiscovery({ ...goodConfig(), scopes_supported: ["launch", "openid", "fhirUser"] }, ehr);
    expect(r.ok).toBe(true);
    expect(r.warnings.join(" ")).toMatch(/patient\/Observation\.rs/);
  });

  it("accepts a resource wildcard in scopes_supported as covering a scope", () => {
    const r = checkDiscovery(
      { ...goodConfig(), scopes_supported: ["launch", "openid", "fhirUser", "patient/*.rs"] },
      ehr,
    );
    expect(r).toMatchObject({ ok: true, warnings: [] });
  });

  it("does not let a narrower wildcard cover a broader scope", () => {
    const r = checkDiscovery(
      { ...goodConfig(), scopes_supported: ["launch", "openid", "fhirUser", "patient/*.r"] },
      ehr,
    );
    expect(r.ok).toBe(true);
    expect(r.warnings.join(" ")).toMatch(/patient\/Observation\.rs/);
    expect(r.warnings.join(" ")).not.toMatch(/patient\/Patient\.r\b/);
  });

  it("matches SMART v1 wildcard scopes", () => {
    const v1 = "launch openid fhirUser patient/Patient.read patient/Observation.read";
    const r = checkDiscovery(
      { ...goodConfig(), scopes_supported: ["launch", "openid", "fhirUser", "patient/*.read"] },
      { launch: "ehr", scope: v1 },
    );
    expect(r).toMatchObject({ ok: true, warnings: [] });
  });

  it("does not warn about scopes when scopes_supported is absent", () => {
    const c = goodConfig();
    delete c.scopes_supported;
    expect(checkDiscovery(c, ehr)).toMatchObject({ ok: true, warnings: [] });
  });
});

describe("scope wording", () => {
  it.each([["patient/*.*"], ["patient/*.read"], ["patient/*.cruds"]])("treats %s as covering the requested reads", (listed) => {
    const r = checkDiscovery({ ...goodConfig(), scopes_supported: ["launch", "openid", "fhirUser", listed] }, ehr);
    expect(r.warnings).toEqual([]);
  });
});

/** A fetch stand-in that records the URL and answers with a fixed response. */
function fakeFetch(respond: () => Response | Promise<Response>) {
  const calls: string[] = [];
  const fn = async (input: string | URL | Request) => {
    calls.push(String(input));
    return respond();
  };
  return { fn: fn as typeof fetch, calls };
}

describe("preflight", () => {
  it("fetches the discovery document from the launch iss", async () => {
    const f = fakeFetch(() => Response.json(goodConfig()));
    const r = await preflight(ISS, ehr, f.fn);
    expect(f.calls).toEqual([`${ISS}/.well-known/smart-configuration`]);
    expect(r.ok).toBe(true);
  });

  it("does not double the slash when the iss ends with one", async () => {
    const f = fakeFetch(() => Response.json(goodConfig()));
    await preflight(`${ISS}/`, ehr, f.fn);
    expect(f.calls).toEqual([`${ISS}/.well-known/smart-configuration`]);
  });

  it("refuses when the server answers with an HTTP error", async () => {
    const f = fakeFetch(() => new Response("nope", { status: 404 }));
    const r = await preflight(ISS, ehr, f.fn);
    expect(r.ok).toBe(false);
    expect(r.problems.join(" ")).toMatch(/404/);
  });

  it("refuses when the body is not JSON", async () => {
    const f = fakeFetch(() => new Response("<html></html>", { status: 200 }));
    const r = await preflight(ISS, ehr, f.fn);
    expect(r.ok).toBe(false);
    expect(r.problems.join(" ")).toMatch(/not valid JSON/);
  });

  it("refuses when the server cannot be reached", async () => {
    const f = fakeFetch(() => Promise.reject(new TypeError("Failed to fetch")));
    const r = await preflight(ISS, ehr, f.fn);
    expect(r.ok).toBe(false);
    expect(r.problems.join(" ")).toMatch(/Failed to fetch/);
  });

  it("runs the document checks on what it fetched", async () => {
    const f = fakeFetch(() => Response.json({ ...goodConfig(), code_challenge_methods_supported: [] }));
    const r = await preflight(ISS, ehr, f.fn);
    expect(r.ok).toBe(false);
    expect(r.problems.join(" ")).toMatch(/S256/);
  });
});

describe("discovery summary", () => {
  it("records what the server published when the check passes", async () => {
    const config = { ...goodConfig(), issuer: ISS, jwks_uri: "https://auth.example/keys", scopes_supported: ["openid"] };
    const r = await preflight(ISS, ehr, fakeFetch(() => Response.json(config)).fn);
    expect(r.summary).toEqual({
      serverUrl: ISS,
      launch: "ehr",
      authorizationEndpoint: "https://auth.example/authorize",
      tokenEndpoint: "https://auth.example/token",
      issuer: ISS,
      jwksUri: "https://auth.example/keys",
      s256: true,
      capabilities: ["launch-ehr", "launch-standalone", "client-public", "context-ehr-patient"],
      warnings: r.warnings,
    });
    expect(r.warnings).toHaveLength(1);
  });

  it("leaves out an issuer or key address that is not text", async () => {
    const r = await preflight(ISS, ehr, fakeFetch(() => Response.json({ ...goodConfig(), issuer: 7 })).fn);
    expect(r.summary?.issuer).toBeUndefined();
    expect(r.summary?.jwksUri).toBeUndefined();
  });

  it("records nothing when the check fails", async () => {
    const r = await preflight(ISS, ehr, fakeFetch(() => Response.json({})).fn);
    expect(r.summary).toBeUndefined();
  });

  const SUMMARY: DiscoverySummary = { serverUrl: ISS, launch: "ehr", s256: true, capabilities: [], warnings: [] };
  const memory = (initial: Record<string, string> = {}) => {
    const data = { ...initial };
    return { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) };
  };

  it("reads back what was saved for the same server", () => {
    const store = memory();
    saveDiscovery(store, SUMMARY);
    expect(readDiscovery(store, ISS)).toEqual(SUMMARY);
  });

  it("never returns another server's summary", () => {
    const store = memory();
    saveDiscovery(store, SUMMARY);
    expect(readDiscovery(store, "https://other.example/fhir")).toBeNull();
  });

  it.each([{}, { "hood.discovery": "not json" }, { "hood.discovery": "null" }, { "hood.discovery": `{"serverUrl":"${ISS}"}` }])(
    "returns null for missing or malformed storage %j",
    (initial) => {
      expect(readDiscovery(memory(initial as Record<string, string>), ISS)).toBeNull();
    },
  );
});
