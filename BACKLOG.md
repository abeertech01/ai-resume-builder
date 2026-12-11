# Backlog

## Tasks

1. 🔄 **Add OAuth sign-up / log-in with Google and GitHub.** Email/password is the only way to sign in today. Add "Continue with Google" and "Continue with GitHub", built from scratch like the rest of auth (authorization-code flow + PKCE + `state`, no Auth.js). Both paths should end with the same `session` cookie and a redirect to `/resumes`. Email/password keeps working as it does now. Plan: `PLAN-oauth.md`.
2. ✅ **Upgrade the app to Next.js 16.** This is more than a Next.js and React version bump. Every dependency moves to its current version, and code written the old way is replaced with the new API (for example, `middleware.ts` → `proxy.ts`, `next lint` → the ESLint CLI with a flat config, Zod 3 → Zod 4). Unused packages are removed along the way. Branch: `chore/next-16-upgrade`. Each step is its own commit. Only packages with a new major version are upgraded here; minor and patch updates wait until the end.
   - ✅ Next.js 16.4 and React 19.3
   - ✅ Accept the `tsconfig` changes Next.js 16 wrote
   - ✅ `middleware.ts` → `proxy.ts`
   - ✅ `next lint` → ESLint CLI with a native flat config
   - ✅ Remove unused `openai` and `svix`
   - ✅ Step 1: Zod 4 and `@hookform/resolvers` 7 (the email field now uses `.pipe(z.email())`, and `NEXT_PUBLIC_BASE_URL` uses `z.url()`)
   - ✅ Step 2: Prisma 7 with the `pg` driver adapter (new `prisma-client` generator, `prisma.config.ts`, no Rust engine, `outputFileTracingIncludes` removed)
   - ✅ Turn off Next.js 16's dev logging of Server Action arguments (it printed passwords)
   - ✅ Step 3: Stripe 23 (no code changes needed)
   - ✅ Step 4: Vercel Blob 2
   - ✅ Step 5: lucide-react 1
   - ✅ Step 6: prettier-plugin-tailwindcss 0.8
   - ✅ Step 7: TypeScript 6 (TypeScript 7 is blocked: `eslint-config-next` and `typescript-eslint` require TypeScript below 6.1)
   - ✅ Step 8: `@types/node` 24 and commit `.nvmrc` (Node 24)
   - ✅ Then: `npm update` for minor and patch versions, `npm audit` down to 0 (three vulnerable nested packages pinned with `overrides` in `package.json`), merged into `dev`. The Vercel preview test was skipped.
   - Not upgraded: ESLint stays on 9, because `eslint-plugin-react`, `eslint-plugin-jsx-a11y` and `eslint-plugin-import` (bundled in `eslint-config-next`) don't support ESLint 10 yet.
   - ✅ Follow-up: fixed the 5 places flagged by `react-hooks/set-state-in-effect` and turned the rule back on in `eslint.config.mjs`.
3. ✅ **Use the same plan names in the app and in Stripe.** The plans are now "Premium" and "Premium Plus" everywhere: the Stripe product names (which customers see at checkout, in the customer portal, and on invoices), the text in the app, the plan levels in the code (`premium` / `premium_plus`), and the price ID env vars (`NEXT_PUBLIC_STRIPE_PRICE_ID_PREMIUM_MONTHLY` / `..._PREMIUM_PLUS_MONTHLY`, also renamed on Vercel).

4. **Add email verification (OTP) and password reset.** Today a password sign-up never checks that the person owns the email. Add a one-time code sent by email (Resend was picked earlier, never installed) that the user types in to verify. Password reset uses the same email sending. Not urgent for an app this size, but it fixes these known gaps:
   - **Someone can take your email first.** Anyone can sign up with *your* email and *their own* password. OAuth handles this case: on the `/link-account` page you can choose "This account isn't mine" and claim the email. But someone who only uses email and password can't sign up with their own email at all, and has no way to get it back.
   - **"This account isn't mine" can delete a real owner's resumes.** A real owner who forgot their password might click it and lose their data. Password reset gives them a safe way back in instead.
   - Once a password account's email is verified, Google/GitHub will link to it directly (no `/link-account` page). See `PLAN-oauth.md`.

## Existing Problems

1. **Decide what to do with `emailVerified`.** The `User.emailVerified` field is unused as of now: nothing reads or writes it. OAuth (task 1) will start setting it, and email verification (task 4) completes it. (Seen in the code.)
2. **Set `metadataBase` in the root layout.** `next build` warns that `metadataBase` isn't set, so the link to `src/app/opengraph-image.png` (the preview image shown when someone shares the site) is built against `http://localhost:3000`. On Vercel, Next.js uses the deployment's own domain, so the live site is fine. Fix: add `metadataBase: new URL(env.NEXT_PUBLIC_BASE_URL)` to the `metadata` export in `src/app/layout.tsx`. (Seen in the build output.)
