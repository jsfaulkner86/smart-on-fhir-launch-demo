import { describe, expect, it } from "vitest";
import { NOT_PROVIDED, type LabRow } from "./labs";
import { renderLabTable, renderNotice, renderPatientHeader } from "./render";

const base: LabRow = {
  id: "1", report: "", test: "Potassium", loinc: "2823-3", value: "4.1", units: "mmol/L",
  range: NOT_PROVIDED, flag: "", effective: "2026-11-02T08:30:00-05:00", state: "current",
};

describe("renderLabTable", () => {
  it("marks corrected results and strikes through withdrawn ones", () => {
    const el = renderLabTable([
      { ...base, id: "c", state: "corrected" },
      { ...base, id: "w", state: "withdrawn" },
    ]);
    expect(el.textContent).toContain("Corrected");
    expect(el.querySelector('tr[data-id="w"]')?.classList.contains("withdrawn")).toBe(true);
    expect(el.textContent).toContain("Withdrawn");
  });

  it("says so when there are no results", () => {
    expect(renderLabTable([]).textContent).toContain("No lab results found for this patient.");
  });

  it("shows lab text as text, never as markup", () => {
    const el = renderLabTable([{ ...base, value: "<img src=x onerror=alert(1)>" }]);
    expect(el.querySelector("img")).toBeNull();
    expect(el.textContent).toContain("<img src=x onerror=alert(1)>");
  });
});

describe("renderPatientHeader", () => {
  it("shows the name, birth date and a synthetic-data note", () => {
    const el = renderPatientHeader({
      resourceType: "Patient", name: [{ given: ["Ada"], family: "Testpatient" }], birthDate: "1980-04-02",
    });
    expect(el.textContent).toContain("Ada Testpatient");
    expect(el.textContent).toContain("1980-04-02");
    expect(el.textContent).toContain("Synthetic sandbox patient");
  });
});

describe("renderNotice", () => {
  it("shows a message with an optional link", () => {
    const el = renderNotice("info", "Start here.", { href: "https://example.org/", text: "launcher" });
    expect(el.getAttribute("role")).toBe("status");
    expect(el.querySelector("a")?.getAttribute("href")).toBe("https://example.org/");
    expect(renderNotice("error", "Stop.").getAttribute("role")).toBe("alert");
  });
});
