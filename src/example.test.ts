import { describe, expect, it } from "vitest";
import { renderExample } from "./example";

describe("renderExample", () => {
  const el = renderExample("./");
  const row = (text: string) => [...el.querySelectorAll("tbody tr")].find((r) => r.textContent?.includes(text));

  it("says first that the results are made up", () => {
    expect(el.querySelector(".note")?.textContent).toContain("made up");
  });
  it("shows a withdrawn, a corrected, an early and a missing result, using the app's own table", () => {
    expect(row("Withdrawn")?.classList.contains("withdrawn")).toBe(true);
    expect(row("Withdrawn")?.textContent).toContain("6.2");
    expect(row("Corrected")).toBeDefined();
    expect(row("Preliminary")).toBeDefined();
    expect(row("Glucose")?.textContent).toContain("not provided");
  });
  it("explains each one in words, and links back", () => {
    expect(el.querySelectorAll("dt")).toHaveLength(4);
    expect(el.querySelector("a")?.getAttribute("href")).toBe("./");
  });
});
