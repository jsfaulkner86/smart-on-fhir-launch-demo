import { describe, expect, it } from "vitest";
import { renderFailures } from "./failures";

describe("renderFailures", () => {
  it("links to an unknown server, a tampered return and a patient-only launch", () => {
    const el = renderFailures({
      launchPage: "https://app.example/launch.html",
      resultsPage: "https://app.example/index.html",
      standaloneIss: "https://ehr.example/sim/x/fhir",
    });
    expect(el.querySelector("h2")?.textContent).toBe("See it fail safely");
    expect([...el.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual([
      "https://app.example/launch.html?iss=https%3A%2F%2Funknown.example%2Ffhir",
      "https://app.example/index.html?code=made-up&state=tampered",
      "https://app.example/launch.html?iss=https%3A%2F%2Fehr.example%2Fsim%2Fx%2Ffhir&demo=patient-only",
    ]);
    expect(el.querySelectorAll("li")[2]?.textContent).toContain("asks for Patient access only");
  });
});
