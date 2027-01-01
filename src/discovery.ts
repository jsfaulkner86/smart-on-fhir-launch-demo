/**
 * Pre-launch check of the server's SMART discovery document (SMART App Launch 2.0, section 2.3).
 *
 * The app asks fhirclient for PKCE with pkceMode "required", and fhirclient reads S256 support only
 * from .well-known/smart-configuration (its /metadata fallback never advertises it). So a launch
 * without a usable discovery document would fail anyway, later and with a library error. This
 * check fails first, before any redirect, and says what the server is missing.
 */

export type DiscoveryCheck = {
  ok: boolean;
  /** Each one stops the launch. */
  problems: string[];
  /** Worth knowing, but not a reason to stop (for example, an incomplete scopes_supported). */
  warnings: string[];
  /** What the server published, kept for the Under the hood view. Set by preflight() when `ok`. */
  summary?: DiscoverySummary;
};

export type DiscoverySummary = {
  serverUrl: string;
  launch: "ehr" | "standalone";
  authorizationEndpoint?: string;
  tokenEndpoint?: string;
  issuer?: string;
  jwksUri?: string;
  s256: boolean;
  capabilities: string[];
  warnings: string[];
};

export type DiscoveryNeeds = { launch: "ehr" | "standalone"; scope: string };

function strings(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

const V2_PERMS = /^c?r?u?d?s?$/;

/** SMART v1 permissions in v2 form, so both wordings of the same access compare equal. */
function toV2(scope: string): string {
  return scope
    .replace(/^((?:patient|user|system)\/[^.]+)\.read$/, "$1.rs")
    .replace(/^((?:patient|user|system)\/[^.]+)\.write$/, "$1.cud")
    .replace(/^((?:patient|user|system)\/[^.]+)\.\*$/, "$1.cruds");
}

/**
 * A requested scope is covered by the same scope, or by one for the same context and the same
 * resource or `*` whose permissions include it: SMART v2 `patient/*.rs` covers `patient/Patient.r`.
 * v1 wording is compared as its v2 equivalent, so `patient/*.*` covers it too.
 */
export function covered(scope: string, supported: Set<string>): boolean {
  if (supported.has(scope)) return true;
  const want = /^(patient|user|system)\/([^.]+)\.(.+)$/.exec(toV2(scope));
  if (want === null) return false;
  const [, context, resource, perms] = want as unknown as [string, string, string, string];
  for (const s of supported) {
    const have = /^(patient|user|system)\/([^.]+)\.(.+)$/.exec(toV2(s));
    if (have === null || have[1] !== context || (have[2] !== resource && have[2] !== "*")) continue;
    const havePerms = have[3] as string;
    if (havePerms === perms) return true;
    if (V2_PERMS.test(perms) && V2_PERMS.test(havePerms) && [...perms].every((p) => havePerms.includes(p))) {
      return true;
    }
  }
  return false;
}

/** Checks a parsed discovery document against what this launch needs. Pure. */
export function checkDiscovery(config: unknown, needs: DiscoveryNeeds): DiscoveryCheck {
  if (typeof config !== "object" || config === null || Array.isArray(config)) {
    return { ok: false, problems: ["The discovery document is not a JSON object."], warnings: [] };
  }
  const c = config as Record<string, unknown>;
  const problems: string[] = [];
  const warnings: string[] = [];

  for (const key of ["authorization_endpoint", "token_endpoint"]) {
    if (typeof c[key] !== "string" || c[key] === "") problems.push(`It has no ${key}.`);
  }
  if (!strings(c.code_challenge_methods_supported).includes("S256")) {
    problems.push("It does not advertise PKCE with S256, which this app requires.");
  }
  const capabilities = strings(c.capabilities);
  const launchCapability = needs.launch === "ehr" ? "launch-ehr" : "launch-standalone";
  for (const cap of [launchCapability, "client-public"]) {
    if (!capabilities.includes(cap)) problems.push(`It does not advertise the ${cap} capability.`);
  }

  if (Array.isArray(c.scopes_supported)) {
    const supported = new Set(strings(c.scopes_supported));
    const missing = needs.scope.split(/\s+/).filter((s) => s && !covered(s, supported));
    if (missing.length > 0) warnings.push(`scopes_supported does not list: ${missing.join(", ")}.`);
  }

  return { ok: problems.length === 0, problems, warnings };
}

/** Fetches `{iss}/.well-known/smart-configuration` and checks it. Never throws. */
export async function preflight(
  iss: string,
  needs: DiscoveryNeeds,
  fetchFn: typeof fetch = fetch,
  timeoutMs = 10_000,
): Promise<DiscoveryCheck> {
  const url = `${iss.replace(/\/$/, "")}/.well-known/smart-configuration`;
  const fail = (problem: string): DiscoveryCheck => ({ ok: false, problems: [problem], warnings: [] });
  let res: Response;
  try {
    res = await fetchFn(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    return fail(`Its discovery document could not be reached (${e instanceof Error ? e.message : String(e)}).`);
  }
  if (!res.ok) return fail(`Its discovery document returned HTTP ${res.status}.`);
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    return fail("Its discovery document is not valid JSON.");
  }
  const check = checkDiscovery(body, needs);
  return check.ok ? { ...check, summary: summarize(iss, needs, body as Record<string, unknown>, check) } : check;
}

function summarize(
  serverUrl: string,
  needs: DiscoveryNeeds,
  c: Record<string, unknown>,
  check: DiscoveryCheck,
): DiscoverySummary {
  const text = (v: unknown) => (typeof v === "string" && v !== "" ? v : undefined);
  return {
    serverUrl,
    launch: needs.launch,
    authorizationEndpoint: text(c.authorization_endpoint),
    tokenEndpoint: text(c.token_endpoint),
    issuer: text(c.issuer),
    jwksUri: text(c.jwks_uri),
    s256: strings(c.code_challenge_methods_supported).includes("S256"),
    capabilities: strings(c.capabilities),
    warnings: check.warnings,
  };
}

const SUMMARY_KEY = "hood.discovery";

/** Keeps the summary for this tab, because signing in leaves the page. */
export function saveDiscovery(storage: Pick<Storage, "setItem">, s: DiscoverySummary): void {
  storage.setItem(SUMMARY_KEY, JSON.stringify(s));
}

/** The saved summary, only if it is well formed and for this server. */
export function readDiscovery(storage: Pick<Storage, "getItem">, serverUrl: string): DiscoverySummary | null {
  try {
    const s = JSON.parse(storage.getItem(SUMMARY_KEY) ?? "null") as DiscoverySummary | null;
    return s?.serverUrl === serverUrl && Array.isArray(s.capabilities) && Array.isArray(s.warnings) ? s : null;
  } catch {
    return null;
  }
}
