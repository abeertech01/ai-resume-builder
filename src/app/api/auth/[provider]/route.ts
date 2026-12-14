import {
  buildAuthorizationUrl,
  setFlowCookies,
} from "@/features/auth/oauth/flow"
import {
  codeChallengeFor,
  generateCodeVerifier,
  generateState,
} from "@/features/auth/oauth/pkce"
import { isOAuthProvider } from "@/features/auth/oauth/providers"
import { checkRateLimit, getClientIp } from "@/features/auth/rateLimit"
import { redirect } from "next/navigation"
import { NextRequest } from "next/server"

// "Continue with Google/GitHub" lands here: make the security values, save
// them in cookies, and send the user to the provider.
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ provider: string }> },
) {
  const { provider } = await params
  if (!isOAuthProvider(provider)) {
    return new Response("Not found", { status: 404 })
  }

  const allowed = await checkRateLimit(`oauth:${await getClientIp()}`, {
    maxAttempts: 10,
    windowMs: 10 * 60 * 1000,
  })
  if (!allowed) redirect("/sign-in?error=rate_limited")

  const state = generateState()
  const codeVerifier = generateCodeVerifier()
  await setFlowCookies(state, codeVerifier)

  redirect(
    buildAuthorizationUrl(
      provider,
      state,
      await codeChallengeFor(codeVerifier),
    ),
  )
}
