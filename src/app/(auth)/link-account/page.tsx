import { getPendingLink } from "@/features/auth/oauth/accounts"
import { getPendingLinkCookie } from "@/features/auth/oauth/flow"
import { redirect } from "next/navigation"
import LinkAccountForm from "./LinkAccountForm"

const PROVIDER_NAMES: Record<string, string> = {
  google: "Google",
  github: "GitHub",
}

export default async function Page() {
  const token = await getPendingLinkCookie()
  const link = token ? await getPendingLink(token) : null

  // No cookie, an unknown token or more than 10 minutes passed.
  if (!link) redirect("/sign-in?error=link_expired")

  return (
    <main className="flex h-screen items-center justify-center p-3">
      <LinkAccountForm
        email={link.user.email}
        providerName={PROVIDER_NAMES[link.provider] ?? link.provider}
      />
    </main>
  )
}
