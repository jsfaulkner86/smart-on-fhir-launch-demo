/**
 * Checks that a sign-in response belongs to the sign-in this tab started. SMART App Launch 2.2.0:
 * "The app SHALL validate the value of the state parameter upon return to the redirect URL."
 *
 * fhirclient's ready() falls back to the stored session key when `state` is missing, so a response
 * with only a `code` would reach the token endpoint. This check runs first and refuses it.
 */
export type CallbackCheck = { ok: true } | { ok: false; reason: string };

const REFUSED: CallbackCheck = {
  ok: false,
  reason: "The sign-in response does not match a sign-in started in this tab.",
};

export function checkCallback(search: string, storage: Pick<Storage, "getItem">): CallbackCheck {
  const params = new URLSearchParams(search);
  if (!["code", "error", "error_description"].some((p) => params.has(p))) return { ok: true };
  let expected: unknown;
  try {
    expected = JSON.parse(storage.getItem("SMART_KEY") ?? "null");
  } catch {
    return REFUSED;
  }
  const returned = params.getAll("state");
  return expected && returned.length === 1 && returned[0] === expected ? { ok: true } : REFUSED;
}
