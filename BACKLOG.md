# Backlog

## Tasks

1. **Add OAuth sign-up / log-in with Google and GitHub.** Email/password is the only way to sign in today. Add "Continue with Google" and "Continue with GitHub", built from scratch like the rest of auth (authorization-code flow + PKCE + `state`, no Auth.js). Both paths should end with the same `session` cookie and a redirect to `/resumes`. Email/password keeps working as it does now. Plan: `PLAN-oauth.md`.
2. 🔄 **Upgrade the app to Next.js 16.** This is more than a Next.js and React version bump. Every dependency moves to its current version, and code written the old way is replaced with the new API (for example, `middleware.ts` → `proxy.ts`, `next lint` → the ESLint CLI with a flat config, Zod 3 → Zod 4). Unused packages are removed along the way. Done so far: Next.js 16 and React 19.3, the `tsconfig` changes Next.js 16 wrote, `proxy.ts`, ESLint CLI, removal of `openai` and `svix`. In progress: Zod 4 and `@hookform/resolvers` 7, and pinning the Node version in `.nvmrc`.

## Existing Problems

1. **Decide what to do with `emailVerified`.** The `User.emailVerified` field is unused as of now: nothing reads or writes it. (Seen in the code.)
2. **Set `metadataBase` in the root layout.** `next build` warns that `metadataBase` isn't set, so the link to `src/app/opengraph-image.png` (the preview image shown when someone shares the site) is built against `http://localhost:3000`. On Vercel, Next.js uses the deployment's own domain, so the live site is fine. Fix: add `metadataBase: new URL(env.NEXT_PUBLIC_BASE_URL)` to the `metadata` export in `src/app/layout.tsx`. (Seen in the build output.)
