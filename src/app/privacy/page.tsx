import { Metadata } from "next"

export const metadata: Metadata = {
  title: "Privacy Policy",
}

export default function Page() {
  return (
    <main className="mx-auto max-w-prose space-y-6 p-3 py-6">
      <h1 className="text-center text-2xl font-bold">Privacy Policy</h1>
      <p className="text-center text-sm text-muted-foreground">
        Effective Date: Dec 23, 2026
      </p>
      <p>
        This Privacy Policy explains what information AI Resume Builder
        (&quot;the Service&quot;) collects, how we use it, and the choices you
        have. By using the Service, you agree to this policy.
      </p>

      <h2 className="text-xl font-semibold">1. Information We Collect</h2>
      <ul className="list-inside list-disc space-y-1">
        <li>
          <strong>Account details:</strong> your email address and your first
          and last name.
        </li>
        <li>
          <strong>Password:</strong> if you sign up with a password, we store
          only a secure hash of it, never the password itself.
        </li>
        <li>
          <strong>Google or GitHub login:</strong> if you sign in with Google or
          GitHub, we receive your account ID, email address, name, and whether
          your email is verified. We do not receive your Google or GitHub
          password, and we do not access any other data in those accounts.
        </li>
        <li>
          <strong>Resume content:</strong> everything you enter into a resume,
          such as work history, education, skills, contact details, and an
          optional photo.
        </li>
        <li>
          <strong>Payment details:</strong> if you subscribe to a paid plan,
          payments are handled by Stripe. We store your Stripe customer and
          subscription IDs, but never your card details.
        </li>
        <li>
          <strong>Security data:</strong> to prevent abuse, we briefly record
          sign-in and sign-up attempts, which may include your email address or
          IP address.
        </li>
      </ul>

      <h2 className="text-xl font-semibold">2. How We Use Your Information</h2>
      <p>
        We use your information only to run the Service: to sign you in, save
        and display your resumes, generate AI suggestions you ask for, process
        subscriptions, and protect accounts from abuse. We do not sell your
        information, and we do not use it for advertising.
      </p>

      <h2 className="text-xl font-semibold">3. Service Providers</h2>
      <p>We rely on these providers to operate the Service:</p>
      <ul className="list-inside list-disc space-y-1">
        <li>
          <strong>Vercel:</strong> hosting and storage of resume photos.
        </li>
        <li>
          <strong>Neon:</strong> database hosting.
        </li>
        <li>
          <strong>Stripe:</strong> payment processing.
        </li>
        <li>
          <strong>Google Gemini:</strong> AI suggestions. Only the resume text
          you submit for a suggestion is sent.
        </li>
        <li>
          <strong>Google and GitHub:</strong> sign-in, if you choose it.
        </li>
      </ul>

      <h2 className="text-xl font-semibold">4. Cookies and Local Storage</h2>
      <p>
        We use cookies only to keep you signed in and to secure the Google and
        GitHub sign-in process. If you build a resume without an account, it is
        stored in your browser&apos;s local storage until you sign up. We do not
        use tracking or advertising cookies.
      </p>

      <h2 className="text-xl font-semibold">5. Data Retention and Deletion</h2>
      <p>
        We keep your information for as long as your account exists. You can
        delete your account at any time from the account menu. This permanently
        deletes your account, resumes, photos, and linked logins, and cancels
        any active subscription. Stripe may keep payment records as required by
        law.
      </p>

      <h2 className="text-xl font-semibold">6. Security</h2>
      <p>
        Passwords are hashed with Argon2id, sessions are stored securely on our
        server, and all traffic is encrypted with HTTPS. No system is perfectly
        secure, but we work to protect your information.
      </p>

      <h2 className="text-xl font-semibold">7. Children</h2>
      <p>
        The Service is not intended for anyone under 18, and we do not knowingly
        collect information from children.
      </p>

      <h2 className="text-xl font-semibold">8. Changes to This Policy</h2>
      <p>
        We may update this policy from time to time. Changes will be posted on
        this page, and the &quot;Effective Date&quot; will be updated.
      </p>

      <h2 className="text-xl font-semibold">9. Contact Us</h2>
      <p>
        If you have any questions about this policy, please contact us at
        abeer.technology@gmail.com.
      </p>
    </main>
  )
}
