import { beforeEach, describe, expect, it } from "vitest";
import { renderHood, renderTabs } from "./hood";
import type { Step, Trace } from "./trace";

const step = (over: Partial<Step> = {}): Step => ({
  id: "discovery",
  title: "Is this system safe to sign in to?",
  term: "Discovery",
  plain: "Yes.",
  status: "ok",
  fields: [{ label: "FHIR server", value: "https://ehr.example/fhir" }],
  why: "Because.",
  spec: "https://hl7.org/spec",
  source: "https://github.com/source",
  ...over,
});
const TRACE: Trace = [
  step(),
  step({ id: "authorize", title: "What did it ask for?" }),
  step({ id: "token", title: "What may it see?", status: "attention" }),
  step({ id: "identity", title: "Who?" }),
  step({ id: "context", title: "Which patient?", status: "not-run" }),
  step({ id: "fhir", title: "What did it read?" }),
];

beforeEach(() => document.body.replaceChildren());

describe("renderHood", () => {
  it("shows six numbered steps with their status in words", () => {
    const el = renderHood(TRACE);
    expect([...el.querySelectorAll("h3")].map((h) => h.textContent)).toEqual([
      "1. Is this system safe to sign in to?",
      "2. What did it ask for?",
      "3. What may it see?",
      "4. Who?",
      "5. Which patient?",
      "6. What did it read?",
    ]);
    expect([...el.querySelectorAll(".step .badge")].map((b) => b.textContent)).toEqual([
      "Passed",
      "Passed",
      "Needs attention",
      "Passed",
      "Did not run",
      "Passed",
    ]);
  });

  it("leads with the plain answer and keeps the rest closed until asked", () => {
    const el = renderHood([step()]);
    expect(el.querySelector(".plain")?.textContent).toBe("Yes.");
    const more = el.querySelector("details.more") as HTMLDetailsElement;
    expect(more.open).toBe(false);
    expect(more.querySelector("summary")?.textContent).toBe("See the technical detail");
    expect(more.querySelector("h4")?.textContent).toBe("Discovery");
    expect(more.querySelector("dl")).not.toBeNull();
    expect(more.querySelector(".why")).not.toBeNull();
  });

  it("shows each value, the explanation, and links to the spec and the code", () => {
    const el = renderHood([step()]);
    expect(el.querySelector("dt")?.textContent).toBe("FHIR server");
    expect(el.querySelector("dd")?.textContent).toBe("https://ehr.example/fhir");
    expect(el.querySelector(".why")?.textContent).toBe("Why it matters: Because.");
    expect([...el.querySelectorAll("a")].map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Specification", "https://hl7.org/spec"],
      ["Source code", "https://github.com/source"],
    ]);
  });

  it("lists requests, and adds raw JSON only when it is opened, once", () => {
    const el = renderHood([
      step({
        id: "fhir",
        requests: [
          { path: "Observation?patient=1", ms: 12, ok: true, resourceType: "Bundle", count: 3, body: { resourceType: "Bundle" } },
          { path: "DiagnosticReport", ms: 7, ok: false, error: "500 error" },
        ],
      }),
    ]);
    const rows = [...el.querySelectorAll(".request")].map((r) => r.querySelector(".summary")?.textContent);
    expect(rows).toEqual(["GET Observation?patient=1 · 12 ms · 3 entries", "GET DiagnosticReport · 7 ms · Failed: 500 error"]);
    expect(el.querySelectorAll(".request details")).toHaveLength(1);
    expect(el.querySelector("pre")).toBeNull();
    const details = el.querySelector(".request details") as HTMLDetailsElement;
    for (const open of [true, false, true]) {
      details.open = open;
      details.dispatchEvent(new Event("toggle"));
    }
    expect(el.querySelectorAll("pre")).toHaveLength(1);
    expect(el.querySelector("pre")?.textContent).toBe('{\n  "resourceType": "Bundle"\n}');
  });

  it("shows markup in values and FHIR data as text", () => {
    const evil = "<img src=x onerror=alert(1)>";
    const el = renderHood([
      step({ fields: [{ label: "User", value: evil }], requests: [{ path: evil, ms: 1, ok: true, body: { name: evil } }] }),
    ]);
    const details = el.querySelector(".request details") as HTMLDetailsElement;
    details.open = true;
    details.dispatchEvent(new Event("toggle"));
    expect(el.querySelector("img")).toBeNull();
    expect(el.querySelector("dd")?.textContent).toBe(evil);
    expect(el.querySelector("pre")?.textContent).toContain(evil);
  });
});

describe("renderTabs", () => {
  const panel = (text: string) => Object.assign(document.createElement("div"), { textContent: text });
  const setup = () => {
    const el = renderTabs([
      { id: "labs", label: "Lab results", panel: panel("labs here") },
      { id: "hood", label: "How it was checked", panel: panel("steps here") },
      { id: "third", label: "Third", panel: panel("third here") },
    ]);
    document.body.append(el);
    const tabs = [...el.querySelectorAll<HTMLElement>("[role=tab]")];
    const panels = [...el.querySelectorAll<HTMLElement>("[role=tabpanel]")];
    /** The one selected tab, after checking every attribute agrees on it. */
    const selected = () => {
      const i = tabs.findIndex((t) => t.getAttribute("aria-selected") === "true");
      expect(tabs.map((t) => t.getAttribute("aria-selected"))).toEqual(tabs.map((_, j) => String(j === i)));
      expect(tabs.map((t) => t.tabIndex)).toEqual(tabs.map((_, j) => (j === i ? 0 : -1)));
      expect(panels.map((p) => p.hidden)).toEqual(tabs.map((_, j) => j !== i));
      return i;
    };
    const press = (key: string) =>
      document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    return { el, tabs, panels, selected, press };
  };

  it("selects the first tab and links each tab to its panel", () => {
    const { el, tabs, panels, selected } = setup();
    expect(el.querySelector("[role=tablist]")).not.toBeNull();
    expect(selected()).toBe(0);
    expect(tabs.map((t) => t.getAttribute("aria-controls"))).toEqual(panels.map((p) => p.id));
    expect(panels.map((p) => p.getAttribute("aria-labelledby"))).toEqual(tabs.map((t) => t.id));
  });

  it("selects a tab on click", () => {
    const { tabs, selected } = setup();
    tabs[1]?.click();
    expect(selected()).toBe(1);
  });

  it("moves selection and focus with the keyboard, wrapping at the ends", () => {
    const { tabs, selected, press } = setup();
    tabs[0]?.focus();
    for (const [key, expected] of [["ArrowRight", 1], ["End", 2], ["ArrowRight", 0], ["ArrowLeft", 2], ["Home", 0]] as const) {
      press(key);
      expect(selected()).toBe(expected);
      expect(document.activeElement).toBe(tabs[expected]);
    }
  });
});
