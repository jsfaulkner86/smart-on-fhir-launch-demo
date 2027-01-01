/** Session values that must never reach the page. */
export type SecretHolder = {
  key?: string;
  codeVerifier?: string;
  tokenResponse?: { access_token?: string; id_token?: string; refresh_token?: string };
};

export function secretsOf(s: SecretHolder | null | undefined): (string | undefined)[] {
  const t = s?.tokenResponse;
  return [s?.key, s?.codeVerifier, t?.access_token, t?.id_token, t?.refresh_token];
}

/** The secrets of a sign-in that is still finishing: the code in the address and the stored session. */
export function pendingSecrets(search: string, storage: Pick<Storage, "getItem">): (string | undefined)[] {
  const code = new URLSearchParams(search).get("code") ?? undefined;
  try {
    const key = JSON.parse(storage.getItem("SMART_KEY") ?? "null") as unknown;
    const session = typeof key === "string" ? (JSON.parse(storage.getItem(key) ?? "null") as SecretHolder | null) : null;
    return [code, ...secretsOf(session)];
  } catch {
    return [code];
  }
}

/**
 * Hides secrets in text from elsewhere: fhirclient's errors include the server's response, which could
 * repeat what it was sent. Very short values are skipped, because hiding them would garble the message.
 */
export function redact(text: string, secrets: (string | undefined)[]): string {
  let out = text;
  for (const secret of secrets) {
    if (!secret || secret.length < 8) continue;
    for (const form of new Set([secret, encodeURIComponent(secret)])) out = out.replaceAll(form, "[hidden]");
  }
  return out;
}
