"use server"

import { z } from "zod"
import { clearPendingLinkCookie, getPendingLinkCookie } from "./flow"
import { redirect } from "next/navigation"
import {
  claimEmailAsNewAccount,
  confirmLinkWithPassword,
  LinkResult,
} from "./accounts"
import { createSession, setSessionCookie } from "../session"

export type LinkActionResult = { error: string }

const passwordSchema = z.string().min(1).max(255)

// "I have the password"
export async function linkWithPassword(
  password: string,
): Promise<LinkActionResult> {
  const token = await getPendingLinkCookie()
  if (!token) redirect("/sign-in?error=link_expired")

  const result = await confirmLinkWithPassword(
    token,
    passwordSchema.parse(password),
  )
  return finish(result)
}

// This account isn't mine
export async function claimAsNewAccount(): Promise<LinkActionResult> {
  const token = await getPendingLinkCookie()
  if (!token) redirect("/sign-in?error=link_expired")

  return finish(await claimEmailAsNewAccount(token))
}

// The same ending for both actions.
async function finish(result: LinkResult): Promise<LinkActionResult> {
  if (result.kind === "wrong_password") return { error: "Wrong password." }
  if (result.kind === "rate_limited") {
    return { error: "Too many attempts. Please try again in a few minutes." }
  }

  // expired or signed_in: either way the note is used up
  await clearPendingLinkCookie()
  if (result.kind === "expired") redirect("/sign-in?error=link_expired")

  const { token, expiresAt } = await createSession(result.userId)
  await setSessionCookie(token, expiresAt)
  redirect("/resumes")
}
