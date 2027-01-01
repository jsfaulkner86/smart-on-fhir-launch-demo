/** One FHIR request this page made, kept in memory only. */
export type RecordedRequest = {
  path: string;
  ms: number;
  ok: boolean;
  error?: string;
  resourceType?: string;
  /** Entries on this page of a search. Absent for a single resource. */
  count?: number;
  body?: unknown;
};

/** Wraps a request function so each call is logged, in call order. Responses and errors pass through unchanged. */
export function record(
  request: (url: string) => Promise<unknown>,
  now: () => number = () => performance.now(),
): { request: (url: string) => Promise<unknown>; log: RecordedRequest[] } {
  const log: RecordedRequest[] = [];
  return {
    log,
    async request(url) {
      const entry: RecordedRequest = { path: url, ms: 0, ok: false };
      log.push(entry);
      const start = now();
      try {
        const body = await request(url);
        const resource = body as { resourceType?: string; entry?: unknown[] } | null | undefined;
        entry.ok = true;
        entry.body = body;
        if (resource?.resourceType) entry.resourceType = resource.resourceType;
        if (resource?.resourceType === "Bundle") entry.count = resource.entry?.length ?? 0;
        return body;
      } catch (e) {
        entry.error = e instanceof Error ? e.message : String(e);
        throw e;
      } finally {
        entry.ms = Math.round(now() - start);
      }
    },
  };
}
