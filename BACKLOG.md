# Backlog

## Tasks

1. **Add OAuth sign-up / log-in with Google and GitHub.** Email/password is the only way to sign in today. Add "Continue with Google" and "Continue with GitHub", built from scratch like the rest of auth (authorization-code flow + PKCE + `state`, no Auth.js). Both paths should end with the same `session` cookie and a redirect to `/resumes`. Email/password keeps working as it does now. Plan: `PLAN-oauth.md`.
2. 🔄 **Upgrade the app to Next.js 16.** This is more than a Next.js and React version bump. Every dependency moves to its current version, and code written the old way is replaced with the new API (for example, `middleware.ts` → `proxy.ts`, `next lint` → the ESLint CLI with a flat config, Zod 3 → Zod 4). Unused packages are removed along the way. Branch: `chore/next-16-upgrade`. Each step is its own commit. Only packages with a new major version are upgraded here; minor and patch updates wait until the end.
   - ✅ Next.js 16.4 and React 19.3
   - ✅ Accept the `tsconfig` changes Next.js 16 wrote
   - ✅ `middleware.ts` → `proxy.ts`
   - ✅ `next lint` → ESLint CLI with a native flat config
   - ✅ Remove unused `openai` and `svix`
   - ✅ Step 1: Zod 4 and `@hookform/resolvers` 7 (the email field now uses `.pipe(z.email())`, and `NEXT_PUBLIC_BASE_URL` uses `z.url()`)
   - ✅ Step 2: Prisma 7 with the `pg` driver adapter (new `prisma-client` generator, `prisma.config.ts`, no Rust engine, `outputFileTracingIncludes` removed)
   - ✅ Turn off Next.js 16's dev logging of Server Action arguments (it printed passwords)
   - ✅ Step 3: Stripe 23 (no code changes needed)
   - 🔄 Fix the cancelled-subscription bug (Existing Problems #3) in its own commit
   - Step 4: Vercel Blob 2
   - Step 5: lucide-react 1
   - Step 6: prettier-plugin-tailwindcss 0.8
   - Step 7: TypeScript 6 (TypeScript 7 is blocked: `eslint-config-next` and `typescript-eslint` require TypeScript below 6.1)
   - Step 8: `@types/node` 24 and commit `.nvmrc` (Node 24)
   - Then: `npm update` for minor and patch versions, look at what `npm audit` still reports, deploy a Vercel preview and test it, merge.
   - Not upgraded: ESLint stays on 9, because `eslint-plugin-react`, `eslint-plugin-jsx-a11y` and `eslint-plugin-import` (bundled in `eslint-config-next`) don't support ESLint 10 yet.
   - Follow-up: fix the 5 places flagged by `react-hooks/set-state-in-effect`, then remove the line that turns the rule off in `eslint.config.mjs`.
3. **Use the same plan names in the app and in Stripe.** The app calls the plans "Premium" (3 resumes) and "Premium Plus" (unlimited), but the Stripe products are named "Pro" and "Pro Plus". Customers see the Stripe names on the checkout page, in the customer portal, and on invoices and receipts, so they see two different names for the same plan. The code is mixed too: the levels are `pro` / `pro_plus` (`src/lib/subscription.ts`) and the env vars are `NEXT_PUBLIC_STRIPE_PRICE_ID_PRO_MONTHLY` / `..._PRO_PLUS_MONTHLY`, while `planNames` in `src/app/(main)/billing/page.tsx` maps them to the Premium names. Pick one pair of names. Renaming the Stripe products (test and live) fixes what customers see without any code change; renaming the code identifiers is optional.

## Existing Problems

1. **Decide what to do with `emailVerified`.** The `User.emailVerified` field is unused as of now: nothing reads or writes it. (Seen in the code.)
2. **Set `metadataBase` in the root layout.** `next build` warns that `metadataBase` isn't set, so the link to `src/app/opengraph-image.png` (the preview image shown when someone shares the site) is built against `http://localhost:3000`. On Vercel, Next.js uses the deployment's own domain, so the live site is fine. Fix: add `metadataBase: new URL(env.NEXT_PUBLIC_BASE_URL)` to the `metadata` export in `src/app/layout.tsx`. (Seen in the build output.)
3. **A cancelled subscription doesn't show as cancelled on `/billing`.** When a customer cancels in the Stripe customer portal, Stripe now schedules it with `cancel_at` (a date, set to the end of the period) and leaves `cancel_at_period_end` as `false`. The webhook only saves `cancel_at_period_end` (`src/app/api/stripe-webhook/route.ts`, in the `create` and `update` of the upsert), so `stripeCancelAtPeriodEnd` stays `false` and the billing page never shows "Your subscription will be cancelled on …". Production has this bug too. Fix: save `subscription.cancel_at_period_end || subscription.cancel_at !== null` in both places. (Seen on 2026-12-08 while testing the Stripe 23 upgrade: the test subscription had `cancel_at` set and the database row had `stripeCancelAtPeriodEnd = false`.)
