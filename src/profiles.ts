/** A FHIR server this app is willing to launch against. */
export type Profile = {
  id: "smart-health-it" | `system-${number}`;
  label: string;
  iss: string;
  clientId: string;
  smartVersion: 1 | 2;
  /**
   * Public sandbox only: also accept `<iss minus /fhir>/sim/<one segment>/fhir`, the form the
   * SMART Health IT launcher uses to carry its launch options in the server address.
   */
  acceptsSimSegment?: boolean;
  /** Set only after a real, recorded run against this server. */
  tested: { date: string; checked: string } | null;
};

type Env = Record<string, string | undefined>;

const PUBLIC_SANDBOX: Profile = {
  id: "smart-health-it",
  label: "SMART Health IT public sandbox",
  iss: "https://launch.smarthealthit.org/v/r4/fhir",
  clientId: "smart-on-fhir-launch-demo",
  smartVersion: 2,
  acceptsSimSegment: true,
  tested: { date: "2026-12-09", checked: "EHR and standalone launch, lab results table (automated in CI)" },
};

/** How many other record systems can be configured. They are numbered: no vendor is named here. */
const MAX_SYSTEMS = 9;

/** The public sandbox, plus each numbered record system whose server and client ID are both configured. */
export function loadProfiles(env: Env): Profile[] {
  const profiles: Profile[] = [PUBLIC_SANDBOX];
  for (let n = 1; n <= MAX_SYSTEMS; n++) {
    const setting = (name: string) => env[`VITE_SYSTEM_${n}_${name}`]?.trim();
    const iss = setting("ISS");
    const clientId = setting("CLIENT_ID");
    if (!iss || !clientId) continue;
    profiles.push({
      id: `system-${n}`,
      label: setting("LABEL") || `Record system ${n}`,
      iss,
      clientId,
      smartVersion: setting("SMART_VERSION") === "1" ? 1 : 2,
      tested: null,
    });
  }
  return profiles;
}

/** Scheme and host are case-insensitive; the path is not. One trailing slash is ignored. */
function normalize(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const path = u.pathname.endsWith("/") ? u.pathname.slice(0, -1) : u.pathname;
  return `${u.protocol}//${u.host}${path}`;
}

/** The allow-list check: the profile whose server matches `iss`, or null for an unknown server. */
export function resolveProfile(iss: string, profiles: Profile[]): Profile | null {
  const wanted = normalize(iss);
  if (wanted === null) return null;
  return (
    profiles.find((p) => {
      const allowed = normalize(p.iss);
      if (allowed === null) return false;
      if (allowed === wanted) return true;
      if (!p.acceptsSimSegment || !allowed.endsWith("/fhir")) return false;
      const root = allowed.slice(0, -"/fhir".length);
      const rest = wanted.startsWith(`${root}/sim/`) ? wanted.slice(`${root}/sim/`.length) : null;
      return rest !== null && /^[A-Za-z0-9_=-]+\/fhir$/.test(rest);
    }) ?? null
  );
}
