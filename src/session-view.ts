import { loadResults } from "./app";
import { readDiscovery } from "./discovery";
import { renderHood, renderTabs } from "./hood";
import { verifyIdentity, type Identity } from "./identity";
import { record } from "./recorder";
import { redact, secretsOf, type SecretHolder } from "./redact";
import { el, renderLabTable, renderNotice, renderPatientHeader } from "./render";
import { buildTrace, type Session } from "./trace";

/** The part of a fhirclient Client this page uses, so it can be tested with a stub. */
export type SessionClient = {
  patient: { id: string | null };
  state: Session & SecretHolder;
  request(url: string): Promise<unknown>;
};

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Reads the patient's data and builds the signed-in page. A failed read is shown, and the steps still appear. */
export async function buildSessionView(
  client: SessionClient,
  storage: Pick<Storage, "getItem">,
  verify: typeof verifyIdentity = verifyIdentity,
): Promise<HTMLElement[]> {
  // A copy, because fhirclient clears the live session on a 401 and the steps describe what was received.
  const token = { ...client.state.tokenResponse };
  const state = { ...client.state, tokenResponse: token };
  const discovery = readDiscovery(storage, state.serverUrl);
  const secrets = secretsOf(state);
  const { request, log } = record(async (url) => {
    try {
      return await client.request(url);
    } catch (e) {
      throw new Error(redact(message(e), secrets));
    }
  });
  const id = client.patient.id;

  const [patient, labs, checked] = await Promise.all([
    settle(id ? (request(`Patient/${encodeURIComponent(id)}`) as Promise<fhir4.Patient>) : Promise.resolve(null)),
    settle(loadResults({ patient: client.patient, request }, token.scope ?? "")),
    verify(token.id_token, {
      issuer: discovery?.issuer,
      clientId: state.clientId ?? "",
      jwksUri: discovery?.jwksUri,
    }),
  ]);

  // Without the discovery summary the check can't run, which says nothing about the server.
  const identity: Identity =
    !discovery && token.id_token && checked.status === "not-verified"
      ? { status: "not-verified", reason: "The server's issuer and keys were not recorded for this session." }
      : checked;

  const top: HTMLElement[] = [];
  if (patient.ok && patient.value) top.push(renderPatientHeader(patient.value));
  const failures = [patient, labs].flatMap((r) => (r.ok ? [] : [message(r.error)]));
  if (failures.length > 0) {
    top.push(
      renderNotice("error", `Could not load everything: ${[...new Set(failures)].join("; ")}`, {
        href: "?reset=1",
        text: "Start again",
      }),
    );
  }

  const labPanel = el("div");
  if (labs.ok) {
    labPanel.append(...labs.value.notices.map((n) => renderNotice("info", n)));
    // Results never appear without the patient they belong to, and "none found" only after a search.
    const searched = log.some((r) => r.path.startsWith("Observation?"));
    if (searched && patient.ok) labPanel.append(renderLabTable(labs.value.rows));
  }
  if (!labs.ok || !patient.ok) labPanel.append(renderNotice("info", "Lab results could not be shown."));

  const trace = buildTrace({ session: state, discovery, identity, requests: log });
  return [
    ...top,
    renderTabs([
      { id: "labs", label: "Lab results", panel: labPanel },
      { id: "hood", label: "How it was checked", panel: renderHood(trace) },
    ]),
  ];
}

type Settled<T> = { ok: true; value: T } | { ok: false; error: unknown };

function settle<T>(p: Promise<T>): Promise<Settled<T>> {
  return p.then(
    (value) => ({ ok: true, value }),
    (error: unknown) => ({ ok: false, error }),
  );
}
