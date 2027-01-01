// @vitest-environment node
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTPayload } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { verifyIdentity } from "./identity";

const ISSUER = "https://ehr.example/fhir";
const CLIENT = "my-app";
const EXPECTED = { issuer: ISSUER, clientId: CLIENT, jwksUri: "https://ehr.example/keys" };

type Pair = Awaited<ReturnType<typeof generateKeyPair>>;
let pair: Pair;
let other: Pair;
let keys: ReturnType<typeof createLocalJWKSet>;

beforeAll(async () => {
  pair = await generateKeyPair("RS256");
  other = await generateKeyPair("RS256");
  keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), alg: "RS256" }] });
});

const now = () => Math.floor(Date.now() / 1000);
/** Signed like the public sandbox's tokens: RS256 with no `kid`. An undefined claim is left out. */
const sign = (claims: JWTPayload = {}, key = pair.privateKey) =>
  new SignJWT({ iss: ISSUER, aud: CLIENT, sub: "u1", iat: now(), exp: now() + 600, fhirUser: "Practitioner/1", ...claims })
    .setProtectedHeader({ alg: "RS256" })
    .sign(key);
const notVerified = (reason: string) => ({ status: "not-verified", reason });

describe("verifyIdentity", () => {
  it("returns who signed in when the token is genuine", async () => {
    expect(await verifyIdentity(await sign(), EXPECTED, keys)).toEqual({
      status: "verified",
      issuer: ISSUER,
      fhirUser: "Practitioner/1",
    });
  });

  it("accepts a genuine token that names no FHIR user", async () => {
    const out = await verifyIdentity(await sign({ fhirUser: undefined }), EXPECTED, keys);
    expect(out).toEqual({ status: "verified", issuer: ISSUER, fhirUser: null });
  });

  it("rejects a token signed by another key", async () => {
    const out = await verifyIdentity(await sign({}, other.privateKey), EXPECTED, keys);
    expect(out).toEqual(notVerified("The signature does not match the server's keys."));
  });

  it.each([
    ["another issuer", { iss: "https://evil.example" }, "The issuer is not the one this server published."],
    ["another app", { aud: "other-app" }, "The token was issued for a different app."],
    ["the past", { exp: 1000 }, "The token has expired."],
    ["no expiry", { exp: undefined }, "The token could not be verified."],
  ])("rejects a token from %s", async (_name, claims, reason) => {
    expect(await verifyIdentity(await sign(claims), EXPECTED, keys)).toEqual(notVerified(reason));
  });

  it("says so when the keys cannot be read", async () => {
    const broken = async () => {
      throw new TypeError("Failed to fetch");
    };
    expect(await verifyIdentity(await sign(), EXPECTED, broken)).toEqual(
      notVerified("The server's keys could not be read."),
    );
  });

  it("rejects a token signed with a shared secret", async () => {
    const secret = new TextEncoder().encode("a-shared-secret-of-at-least-32-bytes!!");
    const token = await new SignJWT({ iss: ISSUER, aud: CLIENT, sub: "u1", iat: now(), exp: now() + 600 })
      .setProtectedHeader({ alg: "HS256" })
      .sign(secret);
    expect(await verifyIdentity(token, EXPECTED, async () => secret)).toEqual(
      notVerified("The token could not be verified."),
    );
  });

  it("never throws on a malformed token", async () => {
    expect(await verifyIdentity("garbage", EXPECTED, keys)).toEqual(notVerified("The token could not be verified."));
  });

  it("explains a missing token or missing server details", async () => {
    expect(await verifyIdentity(undefined, EXPECTED, keys)).toEqual(
      notVerified("The server did not send an ID token."),
    );
    const unpublished = notVerified("The server did not publish an issuer and keys.");
    expect(await verifyIdentity(await sign(), { ...EXPECTED, issuer: undefined }, keys)).toEqual(unpublished);
    expect(await verifyIdentity(await sign(), { ...EXPECTED, jwksUri: undefined }, keys)).toEqual(unpublished);
  });
});
