import SignInForm from "./SignInForm"

// The OAuth routes send failures here as /sign-in?error=<code>.
const OAUTH_ERRORS: Record<string, string> = {
  oauth_denied: "Sign-in was cancelled.",
  oauth_failed: "Something went wrong. Please try again.",
  email_unverified:
    "Your Google or GitHub account has no verified email address.",
  rate_limited: "Too many attempts. Please wait a few minutes and try again.",
  link_expired:
    "That took too long. Please continue with Google or GitHub again.",
}

interface PageProps {
  searchParams: Promise<{ redirect?: string; error?: string }>
}

export default async function Page({ searchParams }: PageProps) {
  // Set by proxy.ts when it sends a logged-out visitor here from a
  // protected page, so they land back where they meant to go after logging
  // in instead of always on /resumes.
  const { redirect, error } = await searchParams

  const initialError =
    error && Object.hasOwn(OAUTH_ERRORS, error)
      ? OAUTH_ERRORS[error]
      : undefined

  return (
    <main className="flex h-screen items-center justify-center p-3">
      <SignInForm redirectTo={redirect} initialError={initialError} />
    </main>
  )
}
