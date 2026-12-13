import "server-only"

// 32 random bytes as base64url: unguessable and
// safe to put in a URL.
function randomToken() {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return Buffer.from(bytes).toString("base64url")
}

export function generateState() {
  return randomToken()
}

export function generateCodeVerifier() {
  return randomToken()
}

// PKCE "S256": the challenge is
// base64url(SHA-256(verifier)), no padding.
export async function codeChallengeFor(verifier: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  )
  return Buffer.from(digest).toString("base64url")
}
