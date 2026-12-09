/** A FHIR server this app is willing to launch against. */
export type Profile = {
  id: "smart-health-it" | "epic" | "athenahealth" | "ecw";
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

const VENDORS: { id: Exclude<Profile["id"], "smart-health-it">; label: string; smartVersion: 1 | 2 }[] = [
  { id: "epic", label: "Epic sandbox", smartVersion: 2 },
  { id: "athenahealth", label: "athenahealth sandbox", smartVersion: 2 },
  { id: "ecw", label: "eClinicalWorks sandbox", smartVersion: 1 },
];

/** The public sandbox, plus each vendor whose server and client ID are both configured. */
export function loadProfiles(env: Env): Profile[] {
  const profiles: Profile[] = [PUBLIC_SANDBOX];
  for (const v of VENDORS) {
    const key = v.id.toUpperCase();
    const iss = env[`VITE_${key}_ISS`]?.trim();
    const clientId = env[`VITE_${key}_CLIENT_ID`]?.trim();
    if (iss && clientId) profiles.push({ ...v, iss, clientId, tested: null });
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
