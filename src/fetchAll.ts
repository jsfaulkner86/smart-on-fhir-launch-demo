export type FetchResult<T> = {
  /** Only entries of the requested resource type. */
  resources: T[];
  /** Warnings the server attached to the search (OperationOutcome entries). */
  issues: string[];
  /** True when more pages existed than maxPages allowed. */
  truncated: boolean;
};

/**
 * Reads every page of a FHIR search, following Bundle.link[relation=next], up to maxPages.
 * Keeps only resources of `type`; server warnings come back as `issues`. Stops if a page repeats.
 */
export async function fetchAll<T extends fhir4.Resource>(
  request: (url: string) => Promise<fhir4.Bundle>,
  firstUrl: string,
  type: T["resourceType"],
  maxPages = 20,
): Promise<FetchResult<T>> {
  const resources: T[] = [];
  const issues: string[] = [];
  const seen = new Set<string>();
  let url: string | undefined = firstUrl;
  while (url && !seen.has(url)) {
    if (seen.size >= maxPages) return { resources, issues, truncated: true };
    seen.add(url);
    const bundle = await request(url);
    for (const e of bundle.entry ?? []) {
      const r = e.resource;
      if (r?.resourceType === type) resources.push(r as T);
      else if (r?.resourceType === "OperationOutcome") {
        for (const i of r.issue ?? []) {
          const text = i.diagnostics ?? i.details?.text;
          if (text) issues.push(`Server note: ${text}`);
        }
      }
    }
    url = bundle.link?.find((l) => l.relation === "next")?.url;
  }
  return { resources, issues, truncated: false };
}
