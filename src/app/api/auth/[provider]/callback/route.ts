import { resolveOAuthUser } from "@/features/auth/oauth/accounts"
import {
  consumeFlowCookies,
  exchangeCode,
  setPendingLinkCookie,
  statesMatch,
} from "@/features/auth/oauth/flow"
import {
  isOAuthProvider,
  OAuthProvider,
  providers,
} from "@/features/auth/oauth/providers"
import { createSession, setSessionCookie } from "@/features/auth/session"
import { redirect } from "next/navigation"
import { NextRequest } from "next/server"

// The provider sends the user back here with ?code=...&state=...
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ provider: string }> },
) {
  const { provider } = await params
  if (!isOAuthProvider(provider)) {
    return new Response("Not found", { status: 404 })
  }

  const target = await handleCallback(provider, request.nextUrl.searchParams)
  redirect(target)
}

// Returns where to send the user next. Every failure becomes a
// /sign-in?error=... address instead of an error page.
async function handleCallback(
  provider: OAuthProvider,
  searchParams: URLSearchParams,
): Promise<string> {
  // Read and delete the flow cookies first, whatever happens next.
  const { state, codeVerifier } = await consumeFlowCookies()

  // The user pressed Cancel at the provider
  if (searchParams.get("error") === "access_denied") {
    return "/sign-in?error=oauth_denied"
  }

  const code = searchParams.get("code")
  if (
    !code ||
    !codeVerifier ||
    !statesMatch(state, searchParams.get("state"))
  ) {
    return "/sign-in?error=oauth_failed"
  }

  try {
    const accessToken = await exchangeCode(provider, code, codeVerifier)
    const profile = await providers[provider].fetchProfile(accessToken)
    const result = await resolveOAuthUser(provider, profile)

    switch (result.kind) {
      case "signed_in": {
        const { token, expiresAt } = await createSession(result.userId)
        await setSessionCookie(token, expiresAt)
        return "/resumes"
      }
      case "needs_confirmation":
        await setPendingLinkCookie(result.pendingToken)
        return "/link-account"
      case "email_unverified":
        return "/sign-in?error=email_unverified"
    }
  } catch (error) {
    console.error(`Oauth callback failed (${provider})`, error)
    return "/sign-in?error=oauth_failed"
  }
}
