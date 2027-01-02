import { el } from "./render";

/** Links that make the app refuse or hold back on purpose, so visitors can see how it responds. */
export function renderFailures(links: { launchPage: string; resultsPage: string; standaloneIss: string }): HTMLElement {
  const demos = [
    {
      text: "A system we do not know",
      href: `${links.launchPage}?iss=${encodeURIComponent("https://unknown.example/fhir")}`,
      note: "A stranger tries to open the app. It refuses before anyone signs in.",
    },
    {
      text: "A sign-in that was tampered with",
      href: `${links.resultsPage}?code=made-up&state=tampered`,
      note: "Someone altered the sign-in on its way back. The app stops before asking for anything.",
    },
    {
      text: "Less permission",
      href: `${links.launchPage}?iss=${encodeURIComponent(links.standaloneIss)}&demo=patient-only`,
      note: "The app may see who the patient is, but not the lab results. It says what it cannot show.",
    },
    {
      text: "Results that changed",
      href: `${links.resultsPage}?example=changed-results`,
      note: "The lab corrects one result and takes another back. The app marks both, so neither looks like an ordinary result.",
    },
  ];
  const section = el("section", undefined, "failures");
  const items = el("ul");
  for (const demo of demos) {
    const item = el("li");
    const a = el("a", demo.text);
    a.href = demo.href;
    item.append(a, el("span", demo.note));
    items.append(item);
  }
  section.append(el("h2", "Now see it hold back"), items);
  return section;
}
