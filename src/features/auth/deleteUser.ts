import "server-only"
import { prisma } from "@/lib/prisma"
import stripe from "@/lib/stripe"
import { del } from "@vercel/blob"

// Everything needed to remove a user for good. Used by deleteAccount and by
// "This account isn't mine" on /link-account.
export async function deleteUserAndData(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      stripeCustomerId: true,
      subscription: { select: { stripeCustomerId: true } },
    },
  })
  if (!user) return

  // Cancel every live Stripe subscription on this customer first, so deleting
  // the account doesn't leave them being billed for a plan tied to a user that
  // no longer exists. They're listed from Stripe rather than taken from the one
  // subscription we have recorded, so a duplicate can't slip through.
  const stripeCustomerId =
    user.subscription?.stripeCustomerId ?? user.stripeCustomerId

  if (stripeCustomerId) {
    try {
      const { data: liveSubscriptions } = await stripe.subscriptions.list({
        customer: stripeCustomerId,
      })

      const results = await Promise.allSettled(
        liveSubscriptions.map(({ id }) => stripe.subscriptions.cancel(id)),
      )

      results.forEach((result) => {
        if (result.status === "rejected") {
          console.error("Failed to cancel a Stripe subscription", result.reason)
        }
      })
    } catch (error) {
      // Best effort, as before: a Stripe hiccup shouldn't stop the account
      // from being deleted. It's logged so it isn't silent.
      console.error("Failed to list Stripe subscriptions", error)
    }
  }

  // DB cascade deletes (below) don't touch external Blob storage, so any
  // uploaded resume photos need to be removed explicitly.
  const resumes = await prisma.resume.findMany({
    where: { userId },
    select: { photoUrl: true },
  })

  await Promise.all(
    resumes
      .filter((resume) => resume.photoUrl)
      .map((resume) => del(resume.photoUrl!).catch(() => {})),
  )

  // Cascades to Resume (and its WorkExperience/Education), UserSubscription,
  // Session, OAuthAccount and OAuthPendingLink via onDelete: Cascade.
  await prisma.user.delete({ where: { id: userId } })
}
