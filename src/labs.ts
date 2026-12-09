/**
 * Turns FHIR lab resources into display rows, following the reference architecture's display rules:
 * show what the lab sent (no unit conversion, no derived flags), mark corrections and withdrawals,
 * and say "not provided" instead of leaving a blank or printing "undefined".
 */
export const NOT_PROVIDED = "not provided";

export type LabRow = {
  id: string;
  report: string;
  test: string;
  loinc: string | null;
  value: string;
  units: string;
  range: string;
  flag: string;
  effective: string;
  state: "current" | "corrected" | "preliminary" | "withdrawn";
};

const LOINC = "http://loinc.org";

function text(cc: fhir4.CodeableConcept | undefined): string | undefined {
  return cc?.text ?? cc?.coding?.find((c) => c.display)?.display ?? cc?.coding?.find((c) => c.code)?.code;
}

function num(q: fhir4.Quantity | undefined): string | undefined {
  return q?.value === undefined ? undefined : String(q.value);
}

function value(o: fhir4.Observation): { value: string; units: string } {
  if (o.valueQuantity) {
    const q = o.valueQuantity;
    const v = num(q);
    return {
      value: v === undefined ? text(o.dataAbsentReason) ?? NOT_PROVIDED : `${q.comparator ?? ""}${v}`,
      units: q.unit ?? q.code ?? NOT_PROVIDED,
    };
  }
  const shown =
    o.valueString ??
    text(o.valueCodeableConcept) ??
    (o.valueBoolean === undefined ? undefined : o.valueBoolean ? "Yes" : "No") ??
    (o.valueInteger === undefined ? undefined : String(o.valueInteger)) ??
    text(o.dataAbsentReason) ??
    NOT_PROVIDED;
  return { value: shown, units: NOT_PROVIDED };
}

function range(o: fhir4.Observation): string {
  const r = o.referenceRange?.[0];
  if (!r) return NOT_PROVIDED;
  if (r.text) return r.text;
  const low = num(r.low);
  const high = num(r.high);
  const unit = r.high?.unit ?? r.low?.unit;
  const suffix = unit ? ` ${unit}` : "";
  if (low !== undefined && high !== undefined) return `${low}–${high}${suffix}`;
  if (low !== undefined) return `≥${low}${suffix}`;
  if (high !== undefined) return `≤${high}${suffix}`;
  return NOT_PROVIDED;
}

function state(status: fhir4.Observation["status"]): LabRow["state"] {
  switch (status) {
    case "corrected":
    case "amended":
      return "corrected";
    case "cancelled":
    case "entered-in-error":
      return "withdrawn";
    case "preliminary":
    case "registered":
      return "preliminary";
    default:
      return "current";
  }
}

function effective(o: fhir4.Observation): string {
  return o.effectiveDateTime ?? o.effectivePeriod?.start ?? o.effectiveInstant ?? o.issued ?? "";
}

function time(s: string): number {
  const t = Date.parse(s);
  return Number.isNaN(t) ? -Infinity : t;
}

export function toRows(observations: fhir4.Observation[], reports: fhir4.DiagnosticReport[] = []): LabRow[] {
  const panelOf = new Map<string, string>();
  for (const r of reports) {
    for (const ref of r.result ?? []) {
      const id = ref.reference?.split("/").pop();
      if (id && !panelOf.has(id)) panelOf.set(id, text(r.code) ?? "");
    }
  }
  const rows = observations.map((o): LabRow => {
    const id = o.id ?? "";
    return {
      id,
      report: panelOf.get(id) ?? "",
      test: text(o.code) ?? NOT_PROVIDED,
      loinc: o.code?.coding?.find((c) => c.system === LOINC)?.code ?? null,
      ...value(o),
      range: range(o),
      flag: o.interpretation?.[0]?.coding?.[0]?.code ?? "",
      effective: effective(o),
      state: state(o.status),
    };
  });
  return rows.sort(
    (a, b) =>
      time(b.effective) - time(a.effective) || a.report.localeCompare(b.report) || a.test.localeCompare(b.test),
  );
}
