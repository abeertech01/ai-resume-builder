# Plan: OAuth Sign-up / Log-in (Google + GitHub)

Branch: `feat/oauth` (off `dev`)

## Goal

A visitor can sign up or log in with **Google** or **GitHub** in one click.
Email/password stays exactly as it is. Both paths end the same way: a row in
`Session`, the same `session` cookie, a redirect to `/resumes`.

Built bare-metal, like the rest of auth (no Auth.js / NextAuth): OAuth 2.0
authorization-code flow + PKCE + `state`, hand-written with `fetch`. The point
is being able to answer "walk me through what happens when someone clicks
Continue with Google" without saying "the library does it".

## Where we are today

**Already in place, so OAuth can reuse it:**

- **Sessions.** After login we create a session and set a cookie
  (`src/features/auth/session.ts`). That code doesn't care _how_ the user
  proved who they are. OAuth only swaps out the "check the password" part.
- **Pages and redirect.** `/sign-in`, `/sign-up` and the navbar exist. Every
  login already ends on `/resumes`, which imports the resume the visitor made
  before logging in. OAuth will end there too, so nothing new is needed.
- **Optional profile fields.** Name and photo can already be empty; the navbar
  shows the email when there's no name.
- **Rate limiting** (`checkRateLimit()`) and **the site URL**
  (`NEXT_PUBLIC_BASE_URL`, used to build the redirect URI) can be reused.
- **Email lowercasing** — done (`emailField` in `src/lib/validation.ts`).
- **Navbar data leak** — fixed (it only gets name and email now).

**Still to solve:**

1. **Users without a password.** The database requires every user to have a
   password (`User.passwordHash`). A Google/GitHub-only user has none, so the
   column becomes optional. Two places are affected:
   - Login — already handles a missing password; only the type changes.
   - Delete account — asks for the password to confirm. An OAuth-only user
     can't, so they need another way (decision B).
2. **Nowhere to store "this is Google user #1234".** Needs a new table. We
   remember people by the provider's user ID, not by email, because an email
   can change at the provider (easily on GitHub; on Google for non-Gmail
   addresses).
3. **Emails are never verified.** Anyone can sign up with someone else's email.
   So "same email = same person" isn't safe on its own. See the
   account-linking decision below.
4. **The proxy blocks the return trip.** The provider sends the user back to
   us before they're logged in, and `proxy.ts` sends anyone not logged in to
   `/sign-in`. So `/api/auth` (and the new `/link-account` page) must be added
   to `publicRoutes`.
5. **There is only one database.** Local, `dev` and production share it, so
   schema changes and test users hit real data immediately.
6. **Nothing installed yet.** No OAuth library (on purpose) and no OAuth env
   vars.

## Decisions locked in

- **Bare-metal**, no Auth.js. If a step turns out disproportionately painful,
  `arctic` (small, provider-agnostic OAuth helper, no session layer) is the
  fallback — not Auth.js.
- **Providers:** Google (OpenID Connect) and GitHub (plain OAuth 2.0 _OAuth App_).
- **PKCE (S256) + `state` on both providers.** Both support it (GitHub: S256
  only, confirmed in their docs).
- **Identity = `(provider, providerAccountId)`** — Google's `sub`, GitHub's
  numeric user id. At login we look this up first; email is only used the
  _first_ time a provider account shows up, to find an existing account or
  create one.
- **The email in our app never changes.** It's set when the account is created
  and nothing (not the provider, not the user) changes it. If someone changes
  their email at GitHub, they still reach the same account via the provider ID.
- **Google and GitHub with the same verified email → one account**, two
  `OAuthAccount` rows.
- **Account linking** — see "Account-linking policy" below.
- **Email verification (OTP) and password reset come later** (BACKLOG). This
  plan doesn't depend on them.
- **Don't store provider tokens.** We only need one profile fetch at login
  time, so no `access_type=offline`, no refresh tokens, no token columns.
- **Profile via API, not ID-token parsing:** Google `userinfo` endpoint
  (`https://openidconnect.googleapis.com/v1/userinfo`), GitHub `GET /user` +
  `GET /user/emails`. The access token arrives directly from the provider's
  token endpoint over TLS, so no JWT signature verification library is needed.
- **Only provider-verified emails count.** Google: `email_verified === true`.
  GitHub: the `primary && verified` entry from `/user/emails` (the `email`
  field on `GET /user` can be null/unverified — never used).
- **Always redirect to `/resumes`** after OAuth. No user-supplied `next` URL in
  v1 (no open-redirect surface; the existing `?redirect=` param set by
  the proxy isn't consumed anywhere today and stays out of scope).
- **Scopes (least privilege):** Google `openid email profile`; GitHub
  `user:email`.

## Account-linking policy (agreed)

Situation: someone clicks "Continue with Google", Google says they own
`a@x.com`, and an account for `a@x.com` already exists in our app.

The trap: password signup never verifies email. Someone could sign up with
_your_ email and _their own_ password. If we just linked your Google login to
that account, their password would still open it and they'd see everything you
add.

The rule:

- **The existing account's email is verified** (`emailVerified` set — it was
  created or already linked through Google/GitHub) → link directly. Both sides
  are proven, so it's safe.
- **The existing account's email was never verified** (every password-only
  account today) → don't link yet. Send them to a **`/link-account`** page:
  _"An account with a@x.com already exists."_ Two choices:
  1. **"I have the password"** → they enter it.
     - Correct → link to the same account, keep the password, set
       `emailVerified`. They've proven both the email (via Google) and the
       password.
     - Wrong → error, retry. Rate-limited.
  2. **"This account isn't mine"** → Google has proven they own the email, so
     **the old account is deleted** (with its resumes, sessions and any Stripe
     subscription — the same cleanup `deleteAccount` does) and a fresh account
     is created for them. Deleting also removes the old password and sessions.
     The page must warn clearly: _"This permanently deletes that account and
     everything in it."_ — because a real owner who only forgot their password
     would lose their resumes.

Between the callback and this page we have to remember "this Google identity is
waiting to be linked". That's a short-lived row in a new `oauth_pending_links`
table, pointed to by an httpOnly cookie holding a random token (stored hashed,
same as sessions; 10 minutes; single use).

When email verification exists, a password account's email can be verified
directly, so it will take the "link directly" path and skip this page.

## Decisions to confirm (proposed defaults — say if you disagree)

### B. Delete-account confirmation for passwordless accounts — before step 9

`deleteAccount` re-checks the password so a hijacked session can't wipe an
account. OAuth-only users have none.

- **Proposed v1:** they type their account email to confirm. This is a
  guard against misclicks, _not_ re-authentication — weaker than the password
  check, and the UI copy should not pretend otherwise.
- Later: real re-authentication (round-trip through the provider again).

## Flow (what we're building)

```
[Continue with Google]  (plain <a href="/api/auth/google">)
  GET /api/auth/google
    - rate limit, generate state + PKCE verifier
    - set httpOnly cookies: oauth_state, oauth_verifier (10 min, path /api/auth, SameSite=Lax)
    - 302 -> accounts.google.com/o/oauth2/v2/auth?...&state=...&code_challenge=...
  ... user consents at Google ...
  GET /api/auth/google/callback?code=...&state=...
    - compare state to cookie (constant time); always clear both cookies
    - POST token endpoint: code + code_verifier + client secret
    - fetch profile -> { id, email, emailVerified, firstName, lastName, imageUrl }
    - resolveOAuthUser(): find / link / create, or "needs confirmation"
    - signed in  -> createSession() + setSessionCookie()  (unchanged code)
                    302 -> /resumes
    - needs confirmation (email matches an unverified account)
                 -> save pending link row + oauth_pending cookie
                    302 -> /link-account
  any failure -> 302 /sign-in?error=<code>

/link-account  (no session yet)
  - "I have the password"  -> check password -> link -> session -> /resumes
  - "This account isn't mine" -> delete old account -> create new -> session -> /resumes
```

Notes that bite if forgotten:

- The state/verifier cookies must be `SameSite=Lax`, not Strict — the callback
  is a cross-site top-level navigation from the provider and Strict cookies
  wouldn't be sent.
- The buttons must be plain `<a>` tags, not `next/link` — `Link` prefetching
  would fire the start route (and set cookies) before anyone clicked.
- `params` in Next 16 route handlers is a `Promise`. Whitelist the provider
  (`google | github`), 404 otherwise.
- Redirect URI = `${NEXT_PUBLIC_BASE_URL}/api/auth/<provider>/callback`, and it
  must match what's registered at the provider _character for character_
  (scheme, host, port, no trailing slash). Use `localhost`, not `127.0.0.1`,
  everywhere — a different origin has a different `localStorage`, which would
  lose the anonymous resume.
- `fetch` calls to providers get a timeout (`AbortSignal.timeout`).
- Show error messages from a fixed code → message map; never reflect the raw
  query string.

## Steps

Each step is sized to be one reviewable commit. I stop after each one so you
can read the diff; commits/pushes happen only when you ask. Steps 1 and 11 have
explicit confirmation points because they touch the shared database and
production.

### ✅ 0. Register the OAuth apps (you, in the provider consoles)

**Google** — Google Cloud Console → _Google Auth Platform_:

1. Branding: app name, support email. (Google may object to `*.vercel.app` as
   an "authorized domain" since it's a public suffix; sign-in with basic scopes
   shouldn't need verification, so this shouldn't block — a custom domain is
   the fix if it does.)
2. Audience: _External_. Starts in **Testing** — only listed test users (max 100) can sign in, so add your own Gmail. Switch to **In production** before
   real users arrive (basic `openid email profile` scopes need no review).
3. Clients → _Create client_ → _Web application_. Authorized redirect URIs:
   - `http://localhost:3000/api/auth/google/callback`
   - `https://ai-resume-builder-eight-kappa.vercel.app/api/auth/google/callback`

**GitHub** — Settings → Developer settings → OAuth Apps → _New OAuth App_:

- Homepage URL: your site. Callback URL:
  `http://localhost:3000/api/auth/github/callback`.
- Production: either add
  `https://ai-resume-builder-eight-kappa.vercel.app/api/auth/github/callback`
  as a second redirect URI on the same app (OAuth Apps allow up to 10), or
  create a separate production app so the laptop and Vercel use different
  secrets. Vercel's Production env vars hold the localhost app's values for now.

Put the four values in your local `.env` **additively** (new lines only — never
edit or delete existing ones; `.env` is not branch-scoped):
`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`,
`GITHUB_CLIENT_SECRET`.

_No code in this step._

### ✅ 1. Schema

`prisma/schema.prisma`:

- `User.passwordHash String` → `String?` (comment: null = OAuth-only account).
- New model:

  ```prisma
  model OAuthAccount {
    provider          String   // "google" | "github"
    providerAccountId String
    userId            String
    user              User     @relation(fields: [userId], references: [id], onDelete: Cascade)
    createdAt         DateTime @default(now())

    @@id([provider, providerAccountId])
    @@index([userId])
    @@map("oauth_accounts")
  }
  ```

  plus `oauthAccounts OAuthAccount[]` on `User`. `provider` is a `String`, not a
  Prisma enum, so adding a provider never needs a schema change (validated by
  a TS union at the boundary).

- New model for the "waiting to be linked" state (see the linking policy):

  ```prisma
  model OAuthPendingLink {
    id                String   @id // hash of the cookie token
    provider          String
    providerAccountId String
    userId            String   // the existing account that matched by email
    user              User     @relation(fields: [userId], references: [id], onDelete: Cascade)
    firstName         String?  // profile, for the "isn't mine" fresh account
    lastName          String?
    imageUrl          String?
    expiresAt         DateTime

    @@index([userId])
    @@map("oauth_pending_links")
  }
  ```

  plus `oauthPendingLinks OAuthPendingLink[]` on `User`.

Then `tsc --noEmit` and fix the type fallout (expected: `deleteAccount`'s
`verifyPassword(session.user.passwordHash, …)` — temporarily guard it; real fix
is step 9).

**Confirmation point:** `prisma db push` against the shared DB. The change is
additive (nullable column + new table, no data loss) so no `--force-reset`, and
the deployed code keeps working — but I'll ask right before running it. One
caveat: the deployed `main` Prisma client still thinks `passwordHash` is
non-null and will error when it reads a null-hash row. Only OAuth-created rows
have that, so until this ships, treat any local OAuth test account as
throwaway and delete it afterwards.

_(Optional isolation: a Neon branch gives dev its own DB copy on infra you
already use. Not required.)_

### ✅ 2. Normalize email casing (prerequisite for linking)

- ✅ Already done: `emailField` (`src/lib/validation.ts`) trims and lowercases,
  so `signUp`/`logIn` store and look up lowercase.
- ✅ Before deploying: check the live `users` table for any mixed-case emails
  (one query; ~5 users). If any exist, lowercase them or make the OAuth lookup
  case-insensitive (`mode: "insensitive"`) — decide when we see the data.

Verify: signing up with `Foo@X.com` then logging in as `foo@x.com` works.

### ✅ 3. Env validation

`src/env.ts`: add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` to `server`, `z.string().min(1)`
like the rest — required, so a missing var fails the build loudly instead of
breaking at runtime.

Vercel needs all four set for **Production and Preview** before this branch
builds there (t3-env validates at build time). Preview URLs change per deploy,
so OAuth itself will only be testable on `localhost` and production.

### ✅ 4. OAuth core (pure functions, no routes yet)

New `src/features/auth/oauth/`:

- `pkce.ts` — `generateState()`, `generateCodeVerifier()` (32 random bytes,
  base64url), `codeChallengeFor(verifier)` (SHA-256 → base64url, no padding).
- `providers.ts` — per-provider config (authorize URL, token URL, scopes,
  client id/secret from `env`) and `fetchProfile(accessToken)` returning one
  normalized shape:
  `{ providerAccountId, email, emailVerified, firstName, lastName, imageUrl }`.
  GitHub: `id` from `/user`; email = primary+verified from `/user/emails`; no
  such entry → `emailVerified: false`. GitHub has one `name` — split on the
  first space, fall back to `login` for `firstName`.
- `flow.ts` — `buildAuthorizationUrl(provider, state, challenge)`,
  `exchangeCode(provider, code, verifier)`, `getRedirectUri(provider)`, and the
  state/verifier cookie helpers (set / read-and-clear).

Verify: a throwaway script checks `codeChallengeFor` against the RFC 7636
Appendix B vector (verifier `dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk` →
challenge `E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM`); `tsc` clean.

### ✅ 5. Account resolution — the security-critical step

`src/features/auth/oauth/accounts.ts` — `resolveOAuthUser(provider, profile)`:

Returns either `{ kind: "user", user }` or `{ kind: "needs_confirmation",
pendingToken }`.

1. `OAuthAccount` exists for `(provider, providerAccountId)` → return that user.
   The email isn't consulted at all.
2. `!profile.emailVerified` → fail with `email_unverified`.
3. Find user by email:
   - none → create `User` (`passwordHash: null`, `emailVerified: now`, names
     and `imageUrl` from profile) **and** `OAuthAccount` in one transaction.
   - exists, `emailVerified` set → create the `OAuthAccount` (link directly).
   - exists, `emailVerified` null → create an `OAuthPendingLink` row (random
     token, store its hash, 10 min) and return `needs_confirmation`. **Never**
     link here.
4. Concurrent double-callback → unique violation (`P2002`) on the composite key
   or on `email`; catch it and re-run the lookup once.

Also in this module, used by the link page (step 8):

- `confirmLinkWithPassword(token, password)` — load the pending row (must
  exist, not expired), rate-limit `link:<userId>`, `verifyPassword`. Correct →
  one transaction: create `OAuthAccount`, set `emailVerified`, delete the
  pending row. Return the user.
- `claimEmailAsNewAccount(token)` — load the pending row; delete the old user
  with the same cleanup as `deleteAccount` (cancel Stripe subscriptions, delete
  blobs, then the row — cascades remove resumes, sessions, pending links); then
  create the fresh `User` + `OAuthAccount` from the pending row. The Stripe and
  blob cleanup gets pulled out of `deleteAccount` into a shared helper so both
  use the same code.

Kept as its own module so the whole "who is this person" policy is readable in
one place.

Verify: against the live DB with a throwaway email (same style as the earlier
rate-limit test), covering: new user, returning user, link into a verified
account, email match on an unverified password account (returns
`needs_confirmation`, nothing linked yet), right/wrong/expired password
confirmation, "isn't mine" (old user and its rows gone, new user created),
unverified provider email refused. Delete the test rows afterwards.

### ✅ 6. Route handlers + proxy

- `src/app/api/auth/[provider]/route.ts` — start (rate-limited via
  `checkRateLimit("oauth:<ip>", …)`, e.g. 10 per 10 min; set cookies; redirect).
  For Google add `prompt=select_account`.
- `src/app/api/auth/[provider]/callback/route.ts` — everything from the flow
  diagram. Provider `?error=access_denied` (user pressed Cancel) →
  `/sign-in?error=oauth_denied`. Every failure path clears the cookies first.
- `src/proxy.ts`: add `"/api/auth"` and `"/link-account"` to `publicRoutes`.
- `needs_confirmation` → set the `oauth_pending` cookie (httpOnly, 10 min,
  `SameSite=Lax`, path `/link-account`) and redirect to `/link-account`.

Verify: full round-trip in a browser with your own Google account, then GitHub;
confirm the callback isn't bounced by the proxy.

### ✅ 7. UI

- New `OAuthButtons` component: "Continue with Google" / "Continue with
  GitHub" (plain `<a>`; inline SVG logos — `lucide-react` 1 has no brand icons,
  neither GitHub nor Google), an "or" divider, styled with the
  existing shadcn `Button` (outline) and theme tokens so light/dark both work.
- Add to `SignInForm.tsx` and `SignUpForm.tsx`. Both are the same buttons —
  OAuth doesn't distinguish sign-up from log-in.
- `sign-in/page.tsx` reads `searchParams.error` and shows a message from a
  fixed map (`oauth_denied`, `oauth_failed`, `email_unverified`,
  `rate_limited`). Only sign-in: every OAuth failure redirects there, never to
  `/sign-up`. Keep the existing `from=editor` copy on sign-up.
- Known limitation: OAuth always lands on `/resumes`, so the proxy's
  `?redirect=` is ignored for OAuth logins.
- Static hint under the password form: "Signed up with Google or GitHub? Use
  that button instead." The password-login error stays generic — a conditional
  hint would reveal which emails are registered.

### ✅ 8. Link-account page

`src/app/(auth)/link-account/page.tsx` + two server actions:

- No valid `oauth_pending` cookie / row → redirect to `/sign-in?error=link_expired`
  (a new message in the sign-in error map).
- Shows _"An account with a@x.com already exists."_ and two choices:
  - **"I have the password"** → password field → `confirmLinkWithPassword`.
    Wrong → error message, stay on the page.
  - **"This account isn't mine"** → a confirm dialog with the warning _"This
    permanently deletes that account and everything in it."_ →
    `claimEmailAsNewAccount`.
- Both success paths: clear the cookie, `createSession()`, redirect to
  `/resumes`.
- A "Cancel" link back to `/sign-in` (the pending row just expires).

Verify: both paths in the browser with a throwaway password account.

### ✅ 9. Fallout of passwordless accounts

- `deleteAccount` (`actions.ts`): if `passwordHash` is null, require the typed
  account email instead of a password (decision B). Otherwise unchanged.
- `DeleteAccountDialog.tsx` / `deleteAccountSchema` (`validation.ts:126`):
  the dialog needs to know which mode to show, and adjust its copy/placeholder.
  That means `Navbar` needs a `hasPassword` flag.
- `(main)/layout.tsx` already passes an explicit `{ firstName, lastName, email }`
  to `Navbar` (the old full-row leak is fixed); add
  `hasPassword: !!session.user.passwordHash` to it.
- Grep for any other code that assumes `passwordHash` is present.

Verify: delete an OAuth-only test account end to end; delete a password
account still works with the password; view-source / RSC payload on a logged-in
page no longer contains the hash.

### ✅ 10. Verification pass

- `npx tsc --noEmit`, `npm run lint`, `npm run build`.
- Manual matrix, both providers where it applies:
  1. New user → lands on `/resumes`, navbar initials right.
  2. Returning user → same `User.id`, no duplicate.
  3. GitHub user with a hidden email → still works via `/user/emails`.
  4. GitHub account with no verified primary email → `email_unverified` message.
  5. Existing password user + same email → `/link-account`. Right password →
     same account, password still works. Wrong password → error.
  6. Same, "isn't mine" → old account and its resumes gone, fresh account.
  7. Google then GitHub with the same email → one user, two `OAuthAccount`
     rows, no `/link-account` page.
  8. Cancel at the provider → `oauth_denied` message, no session.
  9. Tampered / missing `state`, or cookies cleared mid-flow → rejected, no session.
  10. Reusing an already-used callback URL → rejected.
  11. `/link-account` with no / expired pending cookie → back to `/sign-in`.
  12. Anonymous resume in `localStorage` → imported on `/resumes` after OAuth
      signup (`LocalResumeSync`).
  13. Rate limit trips after the configured attempts (start route and
      link-account password).
  14. Log out → log back in with OAuth.
  15. Delete an OAuth-only account.
  16. Password sign-up / login still work untouched.
- README: update the auth line in the tech stack to mention OAuth.
- `WORTH_MENTIONING.md`: add OAuth built from scratch, highlighting recognizing
  users by provider ID (not email) and the `/link-account` flow that blocks
  email pre-hijacking.

### ✅ 11. Ship (each item needs your go-ahead in the moment)

Done 2026-12-23. Both providers reuse their dev client, with the production
callback added next to localhost. Google needed a privacy policy URL before
it would let the app leave Testing, so `/privacy` was added and `/tos` and
`/privacy` were made public in the proxy. Merged to `main`. Google and
GitHub login confirmed on the live site. The schema matches the DB, and no
throwaway OAuth users were left (the step 9 tests deleted their own).

1. Create the production Google client and GitHub OAuth App (step 0 details).
2. Add the four env vars to Vercel — **Production and Preview**.
3. Google: switch the consent screen to _In production_ when you want anyone
   beyond your test users to sign in.
4. `prisma db push` was already applied in step 1 (shared DB); confirm nothing
   further is pending.
5. Merge `feat/oauth` → `dev` → `main`. Before pushing `main` (it auto-deploys),
   confirm `git branch --show-current` and that `tsc` + `build` are clean.
6. Smoke test on the deployed URL: Google, GitHub, password login, delete
   account. Delete any throwaway test users left in the shared DB.

## Out of scope (deliberately, for later)

- Email verification (OTP) + password reset (Resend was picked earlier, never
  installed) — tracked in BACKLOG.
- A settings page to connect / disconnect providers, "set a password" for
  OAuth-only users, and the rule that you can't unlink your last login method.
- Showing the provider avatar (`User.imageUrl` is stored but nothing renders it
  yet, and rendering it via `next/image` would need `remotePatterns` for
  `lh3.googleusercontent.com` and `avatars.githubusercontent.com`).
- Honouring the `?redirect=` param the proxy sets (pre-existing gap).
- More providers, provider re-authentication for delete-account, revisiting the
  20-user cap.
