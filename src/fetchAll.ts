/** Reads every page of a FHIR search, following Bundle.link[relation=next], up to maxPages. */
export async function fetchAll<T>(
  request: (url: string) => Promise<fhir4.Bundle>,
  firstUrl: string,
  maxPages = 20,
): Promise<T[]> {
  const out: T[] = [];
  let url: string | undefined = firstUrl;
  for (let page = 0; url && page < maxPages; page++) {
    const bundle = await request(url);
    for (const e of bundle.entry ?? []) if (e.resource) out.push(e.resource as T);
    url = bundle.link?.find((l) => l.relation === "next")?.url;
  }
  return out;
}
