import "server-only"
import { timingSafeEqual } from "node:crypto"
import { cookies } from "next/headers"
import { z } from "zod"
import { env } from "@/env"
import { providers, type OAuthProvider } from "./providers"

const OAUTH_TIMEOUT_MS = 10_000
const FLOW_COOKIE_MAX_AGE = 60 * 10 // 10 minutes to finish logging in

// --- URLs -----------------------------

// Must match the URI registered at the provider character for character.
export function getRedirectUri(provider: OAuthProvider) {
  return new URL(
    `/api/auth/${provider}/callback`,
    env.NEXT_PUBLIC_BASE_URL,
  ).toString()
}

// Where "Continue with Google/GitHub" sends the user.
export function buildAuthorizationUrl(
  provider: OAuthProvider,
  state: string,
  codeChallenge: string,
) {
  const config = providers[provider]
  const url = new URL(config.authorizeUrl)

  url.searchParams.set("client_id", config.clientId)
  url.searchParams.set("redirect_uri", getRedirectUri(provider))
  url.searchParams.set("response_type", "code")
  url.searchParams.set("scope", config.scopes.join(" "))
  url.searchParams.set("state", state)
  url.searchParams.set("code_challenge", codeChallenge)
  url.searchParams.set("code_challenge_method", "S256")

  // Always show Google's account picker, so someone signed into several
  // Google accounts can choose which one to use.
  if (provider === "google") {
    url.searchParams.set("prompt", "select_account")
  }

  return url.toString()
}

// --- Code exchange --------------------

const tokenResponseSchema = z.object({ access_token: z.string() })

// Trade the one-time code for an access token (server to server).
export async function exchangeCode(
  provider: OAuthProvider,
  code: string,
  codeVerifier: string,
) {
  const config = providers[provider]

  const response = await fetch(config.tokenUrl, {
    method: "POST",
    // Without this, GitHub answers in form-encoded text instead of JSON.
    headers: { Accept: "application/json" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      code_verifier: codeVerifier,
      redirect_uri: getRedirectUri(provider),
      client_id: config.clientId,
      client_secret: config.clientSecret,
    }),
    signal: AbortSignal.timeout(OAUTH_TIMEOUT_MS),
  })

  if (!response.ok) {
    throw new Error(
      `OAuth token exchange failed: ${provider} (${response.status})`,
    )
  }

  // GitHub reports some errors with a 200 status and an `error` field,
  // so a missing access_token is the real failure check: parse throws on it.
  const { access_token } = tokenResponseSchema.parse(await response.json())
  return access_token
}

// --- Flow cookies --------------------

const STATE_COOKIE = "oauth_state"
const VERIFIER_COOKIE = "oauth_verifier"

const flowCookieOptions = {
  httpOnly: true, // JavaScript in the page can't read them
  secure: process.env.NODE_ENV === "production", // HTTPS only in production
  sameSite: "lax", // sent when the provider redirects back; "strict" wouldn't be
  path: "/api/auth", // only sent to our OAuth routes
} as const

export async function setFlowCookies(state: string, codeVerifier: string) {
  const cookieStore = await cookies()
  const options = { ...flowCookieOptions, maxAge: FLOW_COOKIE_MAX_AGE }

  cookieStore.set(STATE_COOKIE, state, options)
  cookieStore.set(VERIFIER_COOKIE, codeVerifier, options)
}

// Read both cookies, then delete them right away so they work only once.
export async function consumeFlowCookies() {
  const cookieStore = await cookies()
  const state = cookieStore.get(STATE_COOKIE)?.value
  const codeVerifier = cookieStore.get(VERIFIER_COOKIE)?.value

  // Deleting = setting an empty value that expires now. It has to use the
  // same `path` as when it was set, which `cookies().delete(name)` can't do.
  const expired = { ...flowCookieOptions, maxAge: 0 }
  cookieStore.set(STATE_COOKIE, "", expired)
  cookieStore.set(VERIFIER_COOKIE, "", expired)

  return { state, codeVerifier }
}

// Compare the state from the cookie with the one in the callback URL.
// timingSafeEqual takes the same time whether the first or last character
// differs, so the response time can't leak how much of a guess was right.
export function statesMatch(
  expected: string | undefined,
  received: string | null,
) {
  if (!expected || !received) return false

  const a = Buffer.from(expected)
  const b = Buffer.from(received)
  return a.length === b.length && timingSafeEqual(a, b)
}

// --- Pending-link cookie ---------------------
// Carries the /link-account token from the callback to that page.

const PENDING_LINK_COOKIE = "oauth_pending"

const pendingLinkCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/link-account", // only sent to that page and its server actions
} as const

export async function setPendingLinkCookie(token: string) {
  const cookieStore = await cookies()
  cookieStore.set(PENDING_LINK_COOKIE, token, {
    ...pendingLinkCookieOptions,
    maxAge: FLOW_COOKIE_MAX_AGE,
  })
}

export async function getPendingLinkCookie() {
  const cookieStore = await cookies()
  return cookieStore.get(PENDING_LINK_COOKIE)?.value
}

export async function clearPendingLinkCookie() {
  const cookieStore = await cookies()
  cookieStore.set(PENDING_LINK_COOKIE, "", {
    ...pendingLinkCookieOptions,
    maxAge: 0,
  })
}
