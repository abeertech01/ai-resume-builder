import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { SESSION_COOKIE_NAME } from "@/features/auth/constants"

const publicRoutes = [
  "/",
  "/sign-in",
  "/sign-up",
  "/api/stripe-webhook",
  // Legal pages: Google's consent screen links to them, so anyone must be
  // able to read them without an account.
  "/tos",
  "/privacy",
  // Anonymous visitors can build one free-tier resume, stored in their
  // browser, without an account — see PLAN-anonymous-resume.md.
  "/editor",
  // OAuth: the provider sends users back before they have a session.
  "/api/auth",
  "/link-account",
]

function isPublicRoute(pathname: string) {
  return publicRoutes.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  )
}

// Optimistic check only: it confirms a session cookie is present, not that
// the session is still valid. Proxy runs before every matched request, so a
// DB lookup here would add a round-trip to every page load. The authoritative
// check happens in the (main) layout and every server action, both of which
// call getCurrentSession() and actually touch the database.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (isPublicRoute(pathname)) return NextResponse.next()

  if (!request.cookies.has(SESSION_COOKIE_NAME)) {
    const signInUrl = new URL("/sign-in", request.url)
    signInUrl.searchParams.set("redirect", pathname)
    return NextResponse.redirect(signInUrl)
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
}
