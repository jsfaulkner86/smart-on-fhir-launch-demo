import { describe, expect, it } from "vitest";
import { checkCallback } from "./callback";

const REASON = "The sign-in response does not match a sign-in started in this tab.";
const store = (v: string | null) => ({ getItem: (k: string) => (k === "SMART_KEY" ? v : null) });

describe("checkCallback", () => {
  it.each([
    ["?code=a", '"k1"'], // state missing
    ["?code=a&state=", '"k1"'], // state empty
    ["?code=a&state=other", '"k1"'], // state different
    ["?code=a&state=k1&state=x", '"k1"'], // state repeated
    ["?code=a&state=k1", null], // nothing stored
    ["?code=a&state=k1", "not json"], // malformed storage
    ["?code=a&state=", '""'], // an empty stored key never matches
    ["?error=access_denied&state=other", '"k1"'],
    ["?error_description=hi", '"k1"'],
  ])("refuses %s with stored key %s", (search, key) => {
    expect(checkCallback(search, store(key))).toEqual({ ok: false, reason: REASON });
  });

  it.each(["?code=a&state=k1", "?error=access_denied&state=k1", ""])("accepts %s", (search) => {
    expect(checkCallback(search, store('"k1"'))).toEqual({ ok: true });
  });
});
