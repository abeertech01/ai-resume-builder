import "server-only"
import { z } from "zod"
import { env } from "@/env"

export const OAUTH_PROVIDERS = ["google", "github"] as const
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number]

export function isOAuthProvider(value: string): value is OAuthProvider {
  return (OAUTH_PROVIDERS as readonly string[]).includes(value)
}

// The one shape the rest of the app sees, whichever provider it came from.
export type OAuthProfile = {
  providerAccountId: string
  email: string | null
  emailVerified: boolean
  firstName: string | null
  lastName: string | null
  imageUrl: string | null
}

const PROVIDER_TIMEOUT_MS = 10_000

// GET a provider API with the user's access token,
// then validate the JSON
async function fetchJson<S extends z.ZodType>(
  url: string,
  accessToken: string,
  schema: S,
  headers: Record<string, string> = {},
): Promise<z.infer<S>> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}`, ...headers },
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
  })

  if (!response.ok) {
    throw new Error(`OAuth profile request failed: ${url} (${response.status})`)
  }

  return schema.parse(await response.json())
}

// --- Google ---------------
const googleUserInfoSchema = z.object({
  sub: z.string(),
  email: z.string().optional(),
  email_verified: z.boolean().optional(),
  given_name: z.string().optional(),
  family_name: z.string().optional(),
  picture: z.string().optional(),
})

async function fetchGoogleProfile(accessToken: string): Promise<OAuthProfile> {
  const info = await fetchJson(
    "https://openidconnect.googleapis.com/v1/userinfo",
    accessToken,
    googleUserInfoSchema,
  )

  return {
    providerAccountId: info.sub,
    email: info.email?.toLowerCase() ?? null,
    emailVerified: info.email_verified === true,
    firstName: info.given_name ?? null,
    lastName: info.family_name ?? null,
    imageUrl: info.picture ?? null,
  }
}

// --- GitHub ---------------

const GITHUB_API_HEADERS = {
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "ai-resume-builder", // GitHub rejects requests without one
}

const githubUserSchema = z.object({
  id: z.number(),
  login: z.string(),
  name: z.string().nullable(),
  avatar_url: z.string(),
})

const githubEmailsSchema = z.array(
  z.object({
    email: z.string(),
    primary: z.boolean(),
    verified: z.boolean(),
  }),
)

async function fetchGitHubProfile(accessToken: string): Promise<OAuthProfile> {
  const [user, emails] = await Promise.all([
    fetchJson(
      "https://api.github.com/user",
      accessToken,
      githubUserSchema,
      GITHUB_API_HEADERS,
    ),
    fetchJson(
      "https://api.github.com/user/emails",
      accessToken,
      githubEmailsSchema,
      GITHUB_API_HEADERS,
    ),
  ])

  // Only the primary, verified address counts. `user.email` is the public
  // profile email: it can be null or unverified, so it's never used.
  const primary = emails.find((entry) => entry.primary && entry.verified)

  // GitHub has a single `name`. Split on the first space;
  // no name -> login
  const [firstName, ...rest] = (user.name ?? "").trim().split(/\s+/)

  return {
    providerAccountId: String(user.id),
    email: primary?.email.toLowerCase() ?? null,
    emailVerified: primary !== undefined,
    firstName: firstName || user.login,
    lastName: rest.join(" ") || null,
    imageUrl: user.avatar_url,
  }
}

// --- Config -----------------

type ProviderConfig = {
  authorizeUrl: string
  tokenUrl: string
  scopes: string[]
  clientId: string
  clientSecret: string
  fetchProfile: (accessToken: string) => Promise<OAuthProfile>
}

export const providers: Record<OAuthProvider, ProviderConfig> = {
  google: {
    authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    scopes: ["openid", "profile", "email"],
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    fetchProfile: fetchGoogleProfile,
  },
  github: {
    authorizeUrl: "https://github.com/login/oauth/authorize",
    tokenUrl: "https://github.com/login/oauth/access_token",
    scopes: ["user:email"],
    clientId: env.GITHUB_CLIENT_ID,
    clientSecret: env.GITHUB_CLIENT_SECRET,
    fetchProfile: fetchGitHubProfile,
  },
}
