import { el } from "./render";

/** Links that make the app refuse or hold back on purpose, so visitors can see how it responds. */
export function renderFailures(links: { launchPage: string; resultsPage: string; standaloneIss: string }): HTMLElement {
  const demos = [
    {
      text: "Unknown server",
      href: `${links.launchPage}?iss=${encodeURIComponent("https://unknown.example/fhir")}`,
      note: "opens the launch page with a server that is not on the allow-list. The app refuses before any sign-in.",
    },
    {
      text: "Tampered sign-in return",
      href: `${links.resultsPage}?code=made-up&state=tampered`,
      note: "returns from sign-in with a state this tab never sent. The app refuses before requesting a token.",
    },
    {
      text: "Reduced permissions",
      href: `${links.launchPage}?iss=${encodeURIComponent(links.standaloneIss)}&demo=patient-only`,
      note: "starts a launch that asks for Patient access only. The app says what it can't show instead of failing.",
    },
  ];
  const section = el("section", undefined, "failures");
  const items = el("ul");
  for (const demo of demos) {
    const item = el("li");
    const a = el("a", demo.text);
    a.href = demo.href;
    item.append(a, `: ${demo.note}`);
    items.append(item);
  }
  section.append(el("h2", "See it fail safely"), items);
  return section;
}
