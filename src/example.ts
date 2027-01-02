import { toRows } from "./labs";
import { el, renderLabTable } from "./render";

/**
 * Made-up results in the states the public sandbox never contains: withdrawn, corrected,
 * preliminary and missing. They go through the same code as real sandbox results.
 */
const DATE = "2026-11-02T08:30:00-05:00";
const quantity = (value: number, unit: string, comparator?: "<") => ({ value, unit, ...(comparator && { comparator }) });
const MADE_UP: fhir4.Observation[] = [
  {
    resourceType: "Observation", id: "made-up-1", status: "entered-in-error", code: { text: "Hemoglobin" }, effectiveDateTime: "2026-11-02T09:15:00-05:00",
    valueQuantity: quantity(6.2, "g/dL"), referenceRange: [{ low: { value: 12 }, high: { value: 16, unit: "g/dL" } }],
  },
  {
    resourceType: "Observation", id: "made-up-2", status: "corrected", code: { text: "Potassium" }, effectiveDateTime: DATE,
    valueQuantity: quantity(4.1, "mmol/L"), referenceRange: [{ low: { value: 3.5 }, high: { value: 5.1, unit: "mmol/L" } }],
  },
  {
    resourceType: "Observation", id: "made-up-3", status: "preliminary", code: { text: "C-reactive protein" }, effectiveDateTime: DATE,
    valueQuantity: quantity(0.5, "mg/dL", "<"),
  },
  { resourceType: "Observation", id: "made-up-4", status: "final", code: { text: "Glucose" }, effectiveDateTime: DATE },
];

const MEANING = [
  ["Withdrawn", "The lab took this one back. It stays visible, crossed out, because someone may have already acted on it."],
  ["Corrected", "The lab changed this number. Anyone who saw the first one needs to know."],
  ["Preliminary", "An early answer that may still change."],
  ["Not provided", "The lab sent no number. A blank could be read as normal, so the app says it is missing."],
] as const;

export function renderExample(back: string): HTMLElement {
  const section = el("section", undefined, "example");
  const meaning = el("dl");
  for (const [mark, text] of MEANING) meaning.append(el("dt", mark), el("dd", text));
  const link = el("a", "Go back", "button secondary");
  link.href = back;
  section.append(
    el("h1", "What happens when a lab result changes?"),
    el("p", "These results are made up. The test patient has no changed results, so this page shows how the app would treat them.", "note"),
    renderLabTable(toRows(MADE_UP)),
    meaning,
    link,
  );
  return section;
}
