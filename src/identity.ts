import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from "jose";

export type Identity =
  | { status: "verified"; issuer: string; fhirUser: string | null }
  | { status: "not-verified"; reason: string };

/** Public-key signatures only, so a token signed with a shared secret is never accepted. */
const ALGORITHMS = ["RS256", "RS384", "ES256", "ES384"];

function reasonFor(e: unknown): string {
  if (e instanceof errors.JWSSignatureVerificationFailed || e instanceof errors.JWKSNoMatchingKey) {
    return "The signature does not match the server's keys.";
  }
  if (e instanceof errors.JWTExpired) return "The token has expired.";
  if (e instanceof errors.JWTClaimValidationFailed && e.reason === "check_failed") {
    if (e.claim === "iss") return "The issuer is not the one this server published.";
    if (e.claim === "aud") return "The token was issued for a different app.";
  }
  return "The token could not be verified.";
}

/**
 * Checks an OpenID Connect ID token: signature, issuer, audience and expiry. fhirclient only decodes
 * the token, so its contents can't be trusted until this passes. Never throws.
 */
export async function verifyIdentity(
  idToken: string | undefined,
  expected: { issuer?: string; clientId: string; jwksUri?: string },
  keys?: JWTVerifyGetKey,
): Promise<Identity> {
  const no = (reason: string): Identity => ({ status: "not-verified", reason });
  if (!idToken) return no("The server did not send an ID token.");
  const { issuer, clientId, jwksUri } = expected;
  if (!issuer || !jwksUri) return no("The server did not publish an issuer and keys.");

  let keysUnreadable = false;
  try {
    const source = keys ?? createRemoteJWKSet(new URL(jwksUri));
    const getKey: JWTVerifyGetKey = async (header, token) => {
      try {
        return await source(header, token);
      } catch (e) {
        keysUnreadable = !(e instanceof errors.JWKSNoMatchingKey || e instanceof errors.JWKSMultipleMatchingKeys);
        throw e;
      }
    };
    const { payload } = await jwtVerify(idToken, getKey, {
      issuer,
      audience: clientId,
      algorithms: ALGORITHMS,
      requiredClaims: ["exp", "iat", "sub"],
      clockTolerance: 60,
    });
    return { status: "verified", issuer, fhirUser: typeof payload.fhirUser === "string" ? payload.fhirUser : null };
  } catch (e) {
    return no(keysUnreadable ? "The server's keys could not be read." : reasonFor(e));
  }
}
