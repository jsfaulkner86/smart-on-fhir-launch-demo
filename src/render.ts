import { NOT_PROVIDED, type LabRow } from "./labs";

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, cls?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text; // always text, never markup
  if (cls) e.className = cls;
  return e;
}

export function renderPatientHeader(p: fhir4.Patient): HTMLElement {
  const name = p.name?.[0];
  const shown = name?.text ?? [...(name?.given ?? []), name?.family ?? ""].join(" ").trim();
  const header = el("header", undefined, "patient");
  header.append(
    el("h1", shown || "Unnamed patient"),
    el("p", `Born ${p.birthDate ?? NOT_PROVIDED}`),
    el("p", "Synthetic sandbox patient: invented for testing, not a real person.", "note"),
  );
  return header;
}

const BADGES: Record<LabRow["state"], string | null> = {
  current: null,
  corrected: "Corrected",
  preliminary: "Preliminary",
  withdrawn: "Withdrawn",
  unknown: "Status unknown",
};

/** Keeps the lab's own local date and time; no time-zone conversion. */
function when(effective: string): string {
  return effective ? effective.replace("T", " ").slice(0, 16) : NOT_PROVIDED;
}

export function renderLabTable(rows: LabRow[]): HTMLElement {
  const section = el("section", undefined, "labs");
  section.append(el("h2", "Lab results"));
  if (rows.length === 0) {
    section.append(el("p", "No lab results found for this patient."));
    return section;
  }
  const table = el("table");
  const head = el("tr");
  for (const h of ["Date", "Test", "Result", "Units", "Reference range", "Flag", "Status"]) head.append(el("th", h));
  table.append(el("thead"), el("tbody"));
  table.tHead?.append(head);
  for (const r of rows) {
    const tr = el("tr", undefined, r.state);
    tr.dataset.id = r.id;
    const test = el("td", r.test);
    if (r.report) test.append(el("span", r.report, "panel"));
    if (r.loinc) test.title = `LOINC ${r.loinc}`;
    const status = el("td");
    const badge = BADGES[r.state];
    if (badge) status.append(el("span", badge, `badge ${r.state}`));
    tr.append(el("td", when(r.effective)), test, el("td", r.value), el("td", r.units), el("td", r.range), el("td", r.flag), status);
    table.tBodies[0]?.append(tr);
  }
  const scroll = el("div", undefined, "table-scroll");
  scroll.tabIndex = 0; // so the keyboard can scroll it on a narrow screen
  scroll.setAttribute("role", "region");
  scroll.setAttribute("aria-label", "Lab results table");
  scroll.append(table);
  section.append(el("p", "Shown as the lab sent them, with no conversions and no judgments added.", "note"), scroll);
  return section;
}

export function renderNotice(
  kind: "error" | "info",
  message: string,
  link?: { href: string; text: string },
): HTMLElement {
  const p = el("p", message, `notice ${kind}`);
  p.setAttribute("role", kind === "error" ? "alert" : "status");
  if (link) {
    const a = el("a", link.text);
    a.href = link.href;
    p.append(" ", a);
  }
  return p;
}
