import "server-only"
import { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/lib/prisma"
import type { OAuthProfile, OAuthProvider } from "./providers"
import { checkRateLimit } from "../rateLimit"
import { verifyPassword } from "../password"
import { deleteUserAndData } from "../deleteUser"

const PENDING_LINK_DURATION_MS = 1000 * 60 * 10 // 10 minutes

// Every possible outcome of an OAuth login. The callback route (step 6)
// handles each `kind` differently.
export type ResolveResult =
  | { kind: "signed_in"; userId: string }
  | { kind: "needs_confirmation"; pendingToken: string }
  | { kind: "email_unverified" }

// --- Pending-link token ---------------------
// Same idea as session tokens: the raw token goes in the user's cookie, the
// database stores only its hash.

function generatePendingToken() {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return Buffer.from(bytes).toString("base64url")
}

export async function hashPendingToken(token: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  )
  return Buffer.from(digest).toString("hex")
}

// --- Resolution --------------------------

export async function resolveOAuthUser(
  provider: OAuthProvider,
  profile: OAuthProfile,
): Promise<ResolveResult> {
  try {
    return await resolveOnce(provider, profile)
  } catch (error) {
    // Two callbacks for the same new person at the same moment (e.g. a
    // double click): both see "no account", both try to create one, and the
    // second hits a unique-constraint error (P2002). Running once more finds
    // the row the first one created.
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return resolveOnce(provider, profile)
    }
    throw error
  }
}

async function resolveOnce(
  provider: OAuthProvider,
  profile: OAuthProfile,
): Promise<ResolveResult> {
  const { providerAccountId } = profile

  // 1. Seen this provider account before? Then we know who it is.
  // The email isn't looked at, so a changed email at the provider doesn't matter.
  const linked = await prisma.oAuthAccount.findUnique({
    where: { provider_providerAccountId: { provider, providerAccountId } },
    select: { userId: true },
  })
  if (linked) return { kind: "signed_in", userId: linked.userId }

  // 2. First time we see it. Only an email the provider has verified may be
  // used to find or create an account.
  if (!profile.email || !profile.emailVerified) {
    return { kind: "email_unverified" }
  }

  const existing = await prisma.user.findUnique({
    where: { email: profile.email },
    select: { id: true, emailVerified: true },
  })

  // 3a. Nobody has this email: create the user and the link together.
  if (!existing) {
    const user = await prisma.user.create({
      data: {
        email: profile.email,
        emailVerified: new Date(),
        firstName: profile.firstName,
        lastName: profile.lastName,
        imageUrl: profile.imageUrl,
        oauthAccounts: {
          create: {
            provider,
            providerAccountId,
          },
        },
      },
      select: { id: true },
    })
    return { kind: "signed_in", userId: user.id }
  }

  // 3b. The account's email is already proven (it came from Google/GitHub),
  // so linking is safe
  if (existing.emailVerified) {
    await prisma.oAuthAccount.create({
      data: {
        provider,
        providerAccountId,
        userId: existing.id,
      },
    })
    return { kind: "signed_in", userId: existing.id }
  }

  // 3c. Never verified: anyone could have registered it with this email.
  // Don't link. Save a pending note and ask on /link-account.
  const pendingToken = generatePendingToken()

  // Remove old notes nobody finished, so the table doesn't grow forever.
  await prisma.oAuthPendingLink.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  })
  await prisma.oAuthPendingLink.create({
    data: {
      id: await hashPendingToken(pendingToken),
      provider,
      providerAccountId,
      userId: existing.id,
      firstName: profile.firstName,
      lastName: profile.lastName,
      imageUrl: profile.imageUrl,
      expiresAt: new Date(Date.now() + PENDING_LINK_DURATION_MS),
    },
  })

  return { kind: "needs_confirmation", pendingToken }
}

// --- /link-account -------------------

// What both /link-account answers can lead do.
export type LinkResult =
  | { kind: "signed_in"; userId: string }
  | { kind: "expired" }
  | { kind: "wrong_password" }
  | { kind: "rate_limited" }

// Find the pending note for the token in the user's cookie. Expired or
// unknown → null.
export async function getPendingLink(token: string) {
  const link = await prisma.oAuthPendingLink.findUnique({
    where: { id: await hashPendingToken(token) },
    include: {
      user: { select: { email: true, passwordHash: true } },
    },
  })

  if (!link || link.expiresAt < new Date()) return null

  return link
}

export async function confirmLinkWithPassword(
  token: string,
  password: string,
): Promise<LinkResult> {
  const link = await getPendingLink(token)
  if (!link) return { kind: "expired" }

  const allowed = await checkRateLimit(`login:${link.user.email}`, {
    maxAttempts: 5,
    windowMs: 5 * 60 * 1000,
  })
  if (!allowed) return { kind: "rate_limited" }

  const passwordHash = link.user.passwordHash
  if (!passwordHash || !(await verifyPassword(passwordHash, password))) {
    return { kind: "wrong_password" }
  }

  // All three happen together or not at all.
  await prisma.$transaction([
    prisma.oAuthAccount.create({
      data: {
        provider: link.provider,
        providerAccountId: link.providerAccountId,
        userId: link.userId,
      },
    }),
    // They're proven both the email (via the provider) and password.
    prisma.user.update({
      where: { id: link.userId },
      data: { emailVerified: new Date() },
    }),
    prisma.oAuthPendingLink.delete({
      where: { id: link.id },
    }),
  ])

  return { kind: "signed_in", userId: link.userId }
}

// "This account isn't mine": the provider has proven they own the email, so
// the old account (and everything in it) is deleted and a fresh one created.
export async function claimEmailAsNewAccount(
  token: string,
): Promise<LinkResult> {
  const link = await getPendingLink(token)
  if (!link) return { kind: "expired" }

  // Also removes this pending note, through the cascade
  await deleteUserAndData(link.userId)

  const user = await prisma.user.create({
    data: {
      email: link.user.email,
      emailVerified: new Date(),
      firstName: link.firstName,
      lastName: link.lastName,
      imageUrl: link.imageUrl,
      oauthAccounts: {
        create: {
          provider: link.provider,
          providerAccountId: link.providerAccountId,
        },
      },
    },
    select: { id: true },
  })

  return { kind: "signed_in", userId: user.id }
}
