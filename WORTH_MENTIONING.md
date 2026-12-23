# Worth Mentioning

Things from this project worth putting on a resume or portfolio, or bringing up in an interview. Each entry has a one-line **resume bullet** and the **story** behind it.

---

## 1. Auth built from scratch (replaced Clerk)

**Resume bullet:** Replaced a third-party auth provider (Clerk) with a custom authentication system: Argon2id password hashing, hashed database-backed sessions, timing-safe login, and rate limiting.

**Story:**

- Passwords are hashed with **Argon2id** using OWASP's recommended parameters.
- The session token is a random value in an `httpOnly` cookie. The database stores only its **SHA-256 hash**, so a leaked database can't be used to log in as anyone.
- **Login is timing-safe.** When the email doesn't exist, login still checks the password against a dummy hash, so an attacker can't tell from the response time which emails are registered.
- **Rate limiting** on login and sign-up reuses the app's existing Postgres database instead of adding a new service such as Redis.
- Auth is checked in two layers. The proxy runs on the Edge runtime, which can't reach the database, so it only checks that a session cookie exists. The real session check happens on the server, in every protected layout and every server action.

## 2. Google and GitHub login built from scratch (no auth library)

**Resume bullet:** Added Google and GitHub sign-in with the OAuth 2.0 authorization-code flow and PKCE, written without an auth library, including safe linking of social logins to existing password accounts.

**Story:**

- **The whole flow is hand-written:** the `state` value (login CSRF protection, compared in constant time), the PKCE verifier and S256 challenge, the server-to-server code exchange, and Zod validation of every provider response. The short-lived values live in `httpOnly` cookies scoped to the OAuth routes and are deleted on first use, so a callback URL can't be replayed.
- **Users are recognized by the provider's account ID, not their email.** People change their Google or GitHub email, but the ID never changes, so a returning user always reaches the same account, and the app's email stays fixed.
- **It blocks email pre-hijacking.** An attacker could sign up with a password using someone else's email and wait for the real owner to use "Continue with Google". Auto-linking would put both of them in one account. Instead, if the existing account's email was never verified, the user goes to a `/link-account` page: enter that account's password to link it, or say "this account isn't mine" to delete it and start fresh. Accounts whose email is already verified link directly, so Google and GitHub with the same verified email end up on one account.
- **Edge cases are handled:** two simultaneous first logins (a unique-constraint retry), GitHub accounts with a hidden email (the primary verified address comes from `/user/emails`), rate limiting on the start route and the link-account password, and account deletion for users who have no password.
- After an OAuth login, the app creates the **same session** as a password login, so nothing else in the app had to change.

## 3. Next.js 15 → 16 upgrade of the whole dependency tree

**Resume bullet:** Upgraded a production Next.js app from 15 to 16 and moved every dependency to its latest major version (React 19, Prisma 7, Zod 4, Stripe 23, TypeScript 6). `npm audit` went from 26 vulnerabilities to 0.

**Story:**

- Each step was its own small commit, checked with `tsc`, lint and a production build before the next one.
- APIs that changed were migrated, not just version-bumped (`middleware.ts` → `proxy.ts`, `next lint` → the ESLint CLI with a flat config, the deprecated Zod APIs → the new ones).
- **Prisma 7 removed the Rust query engine.** On Prisma 6, production broke on Vercel because the Linux engine binary wasn't bundled into the serverless functions, which took two config workarounds to fix. Prisma 7 has no binary, so both workarounds were deleted.
- **Vulnerabilities went from 26 to 0** without `npm audit fix --force`, which can silently downgrade packages. The last few were nested dependencies, pinned with `overrides` in `package.json` that apply only under the package that pulls each one in.

## 4. React performance: removed setState-in-effect

**Resume bullet:** Removed setState calls from `useEffect`, which caused an extra render, using React 19 patterns, and turned on the lint rule that blocks the pattern from coming back.

**Story:**

- **The problem:** calling `setState` inside `useEffect` makes React render, show the result on screen, run the effect, then render a second time. That's wasted work, and the stale first frame can briefly show on screen.
- **Fixes:**
  - Adjust state during render instead. React throws away the first render before anything reaches the screen, so the screen updates once instead of twice.
  - Read `localStorage` with a lazy `useState` initializer behind a `useSyncExternalStore`-based `useIsClient` hook. There's no "render empty, then fill in" step and no hydration mismatch.
- The `react-hooks/set-state-in-effect` lint rule was turned back on, so lint now fails on this pattern.

## 5. Build a resume without an account, synced on sign-up

**Resume bullet:** Let visitors build a resume without an account. It's saved in `localStorage` and imported into their account automatically when they sign up.

**Story:** It lets people try the product before signing up. The resume autosaves in the browser, and after sign-up it's imported exactly once.

## 6. Production bugs found and fixed

- **A Vercel deploy was blocked by a CVE.** `next@15.3.2` had a critical remote code execution vulnerability (CVSS 10.0). I upgraded to the patched 15.x release, which kept the major-version upgrade out of an emergency fix.
- **Stripe cancellations never showed in the app.** Stripe's customer portal schedules a cancellation by setting a date in `cancel_at` and leaves `cancel_at_period_end` false, but the webhook only checked `cancel_at_period_end`. I found it by testing the webhook locally with the Stripe CLI.
