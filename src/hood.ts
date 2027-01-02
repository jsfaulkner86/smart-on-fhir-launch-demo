import type { RecordedRequest } from "./recorder";
import { el } from "./render";
import type { Step, Trace } from "./trace";

const STATUS: Record<Step["status"], { text: string; badge: string }> = {
  ok: { text: "Passed", badge: "passed" },
  attention: { text: "Needs attention", badge: "corrected" },
  "not-run": { text: "Did not run", badge: "unknown" },
};

function link(href: string, text: string): HTMLAnchorElement {
  const a = el("a", text);
  a.href = href;
  return a;
}

function renderRequest(r: RecordedRequest): HTMLElement {
  const item = el("li", undefined, "request");
  const parts = [`GET ${r.path}`, `${r.ms} ms`];
  if (r.count !== undefined) parts.push(`${r.count} ${r.count === 1 ? "entry" : "entries"}`);
  if (!r.ok) parts.push(`Failed: ${r.error ?? "unknown error"}`);
  item.append(el("span", parts.join(" · "), "summary"));
  if (r.body === undefined) return item;

  const details = el("details");
  details.append(el("summary", "Raw JSON"));
  // Built on first open: a page of results can be large.
  details.addEventListener("toggle", () => {
    if (details.open && !details.querySelector("pre")) details.append(el("pre", JSON.stringify(r.body, null, 2)));
  });
  item.append(details);
  return item;
}

function renderStep(step: Step, index: number): HTMLElement {
  const section = el("li", undefined, "step");
  const status = STATUS[step.status];
  const head = el("div", undefined, "step-head");
  head.append(el("h3", `${index + 1}. ${step.title}`), el("span", status.text, `badge ${status.badge}`));

  const values = el("dl");
  for (const field of step.fields) values.append(el("dt", field.label), el("dd", field.value));
  // The plain answer comes first. Everything technical waits until it is asked for.
  const more = el("details", undefined, "more");
  more.append(el("summary", "See the technical detail"), el("h4", step.term), values);
  section.append(head, el("p", step.plain, "plain"), more);

  if (step.requests?.length) {
    const requests = el("ol", undefined, "requests");
    requests.append(...step.requests.map(renderRequest));
    more.append(requests);
  }

  const links = el("p", undefined, "note");
  links.append(link(step.spec, "Specification"), " · ", link(step.source, "Source code"));
  more.append(el("p", `Why it matters: ${step.why}`, "why"), links);
  return section;
}

/** The launch, step by step. Takes only the trace, which is already masked. */
export function renderHood(trace: Trace): HTMLElement {
  const section = el("section", undefined, "hood");
  const steps = el("ol", undefined, "steps");
  steps.append(...trace.map(renderStep));
  section.append(
    el("h2", "How it was checked"),
    el("p", "Six questions the app answered before it showed anything. These are from your own visit, not a recording.", "note"),
    steps,
  );
  return section;
}

/** Accessible tabs: arrow keys, Home and End move between them. The first tab starts selected. */
export function renderTabs(tabs: { id: string; label: string; panel: HTMLElement }[]): HTMLElement {
  const root = el("div", undefined, "tabs");
  const bar = el("div");
  bar.setAttribute("role", "tablist");
  const buttons = tabs.map((t) => {
    const button = el("button", t.label);
    button.type = "button";
    button.id = `tab-${t.id}`;
    button.setAttribute("role", "tab");
    button.setAttribute("aria-controls", `panel-${t.id}`);
    t.panel.id = `panel-${t.id}`;
    t.panel.setAttribute("role", "tabpanel");
    t.panel.setAttribute("aria-labelledby", button.id);
    return button;
  });

  const select = (index: number) => {
    buttons.forEach((button, i) => {
      button.setAttribute("aria-selected", String(i === index));
      button.tabIndex = i === index ? 0 : -1;
    });
    tabs.forEach((t, i) => (t.panel.hidden = i !== index));
  };
  buttons.forEach((button, i) => {
    button.addEventListener("click", () => select(i));
    button.addEventListener("keydown", (e) => {
      const last = buttons.length - 1;
      const target = { ArrowRight: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, Home: 0, End: last }[e.key];
      if (target === undefined) return;
      e.preventDefault();
      select(target);
      buttons[target]?.focus();
    });
  });
  select(0);
  bar.append(...buttons);
  root.append(bar, ...tabs.map((t) => t.panel));
  return root;
}
