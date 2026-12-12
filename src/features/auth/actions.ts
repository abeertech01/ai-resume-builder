"use server";

import { prisma } from "@/lib/prisma";
import stripe from "@/lib/stripe";
import { del } from "@vercel/blob";
import {
  logInSchema,
  LogInValues,
  signUpSchema,
  SignUpValues,
} from "@/lib/validation";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { dummyPasswordHash, hashPassword, verifyPassword } from "./password";
import { checkRateLimit, getClientIp } from "./rateLimit";
import {
  clearSessionCookie,
  createSession,
  getCurrentSession,
  invalidateSessionToken,
  SESSION_COOKIE_NAME,
  setSessionCookie,
} from "./session";

export type AuthActionResult = { error: string };

// `redirectTo` comes from a query param (?redirect=) that proxy.ts sets,
// but anyone can put anything there — e.g. a link to this app's own real
// /sign-in page with ?redirect=https://evil.example. Only ever redirecting to
// a same-site path (starts with a single "/", never "//" or "/\", both of
// which browsers can treat as protocol-relative and send off-site) keeps a
// crafted link from using a real login on this site to bounce someone
// elsewhere right after they authenticate.
function safeRedirectTarget(redirectTo: string | undefined): string {
  if (
    redirectTo &&
    redirectTo.startsWith("/") &&
    !redirectTo.startsWith("//") &&
    !redirectTo.startsWith("/\\")
  ) {
    return redirectTo;
  }
  return "/resumes";
}

export async function signUp(values: SignUpValues): Promise<AuthActionResult> {
  const { firstName, lastName, email, password } = signUpSchema.parse(values);

  const ip = await getClientIp();
  const allowed = await checkRateLimit(`signup:${ip}`, {
    maxAttempts: 5,
    windowMs: 60 * 60 * 1000,
  });

  if (!allowed) {
    return { error: "Too many signup attempts. Please try again later." };
  }

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existingUser) {
    return { error: "An account with this email already exists." };
  }

  const passwordHash = await hashPassword(password);

  const user = await prisma.user.create({
    data: { email, passwordHash, firstName, lastName },
  });

  const { token, expiresAt } = await createSession(user.id);
  await setSessionCookie(token, expiresAt);

  redirect("/resumes");
}

export async function logIn(
  values: LogInValues,
  redirectTo?: string,
): Promise<AuthActionResult> {
  const { email, password } = logInSchema.parse(values);

  // logInSchema already lowercases email, so this key and the findUnique
  // lookup below always agree on casing.
  const allowed = await checkRateLimit(`login:${email}`, {
    maxAttempts: 5,
    windowMs: 5 * 60 * 1000,
  });

  if (!allowed) {
    return {
      error: "Too many login attempts. Please try again in a few minutes.",
    };
  }

  const user = await prisma.user.findUnique({ where: { email } });

  const validPassword = await verifyPassword(
    user?.passwordHash ?? (await dummyPasswordHash),
    password,
  );

  if (!user || !validPassword) {
    return { error: "Invalid email or password." };
  }

  const { token, expiresAt } = await createSession(user.id);
  await setSessionCookie(token, expiresAt);

  redirect(safeRedirectTarget(redirectTo));
}

export async function logOut() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (token) await invalidateSessionToken(token);
  await clearSessionCookie();
  redirect("/");
}

export async function deleteAccount(
  password: string,
): Promise<AuthActionResult> {
  const session = await getCurrentSession();

  if (!session) {
    throw new Error("Unauthorized");
  }

  // Temporary: OAuth-only accounts get their
  // own confirmation in step 9.
  if (!session.user.passwordHash) {
    return { error: "Account deletion isn't available for this account yet." };
  }

  const validPassword = await verifyPassword(
    session.user.passwordHash,
    password,
  );

  if (!validPassword) {
    return { error: "Incorrect password." };
  }

  const subscription = await prisma.userSubscription.findUnique({
    where: { userId: session.user.id },
  });

  // Cancel every live Stripe subscription on this customer first, so deleting
  // the account doesn't leave them being billed for a plan tied to a user that
  // no longer exists. They're listed from Stripe rather than taken from the one
  // subscription we have recorded, so a duplicate can't slip through.
  const stripeCustomerId =
    subscription?.stripeCustomerId ?? session.user.stripeCustomerId;

  if (stripeCustomerId) {
    try {
      const { data: liveSubscriptions } = await stripe.subscriptions.list({
        customer: stripeCustomerId,
      });

      const results = await Promise.allSettled(
        liveSubscriptions.map(({ id }) => stripe.subscriptions.cancel(id)),
      );

      results.forEach((result) => {
        if (result.status === "rejected") {
          console.error(
            "Failed to cancel a Stripe subscription",
            result.reason,
          );
        }
      });
    } catch (error) {
      // Best effort, as before: a Stripe hiccup shouldn't stop the account
      // from being deleted. It's logged so it isn't silent.
      console.error("Failed to list Stripe subscriptions", error);
    }
  }

  // DB cascade deletes (below) don't touch external Blob storage, so any
  // uploaded resume photos need to be removed explicitly.
  const resumes = await prisma.resume.findMany({
    where: { userId: session.user.id },
    select: { photoUrl: true },
  });

  await Promise.all(
    resumes
      .filter((resume) => resume.photoUrl)
      .map((resume) => del(resume.photoUrl!).catch(() => {})),
  );

  // Cascades to Resume (and its WorkExperience/Education), UserSubscription,
  // and Session via onDelete: Cascade in the schema.
  await prisma.user.delete({ where: { id: session.user.id } });

  await clearSessionCookie();
  redirect("/");
}
