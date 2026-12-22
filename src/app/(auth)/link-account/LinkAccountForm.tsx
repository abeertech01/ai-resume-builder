"use client"

import LoadingButton from "@/components/LoadingButton"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  claimAsNewAccount,
  linkWithPassword,
} from "@/features/auth/oauth/actions"
import Link from "next/link"
import { useState, useTransition } from "react"

interface LinkAccountFormProps {
  email: string
  providerName: string
}

export default function LinkAccountForm({
  email,
  providerName,
}: LinkAccountFormProps) {
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string>()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  function onLink(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(undefined)
    startTransition(async () => {
      const result = await linkWithPassword(password)
      if (result?.error) setError(result.error)
    })
  }

  function onClaim() {
    startTransition(async () => {
      await claimAsNewAccount()
    })
  }

  return (
    <div className="w-full max-w-md space-y-6">
      <div className="space-y-1.5 text-center">
        <h1 className="font-heading text-2xl font-semibold">
          This email already has an account
        </h1>
        <p className="text-sm text-muted-foreground">
          An account with{" "}
          <span className="font-medium text-foreground">{email}</span> already
          exists. Is it yours?
        </p>
      </div>

      <form onSubmit={onLink} className="space-y-3">
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="space-y-2">
          <Label htmlFor="password">
            It&apos;s mine. Enter its password to connect {providerName}.
          </Label>
          <Input
            id="password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            autoFocus
          />
        </div>
        <LoadingButton type="submit" className="w-full" loading={isPending}>
          Connect {providerName}
        </LoadingButton>
      </form>

      <div className="space-y-2 text-center text-sm">
        <Button
          variant="link"
          className="text-destructive"
          onClick={() => setConfirmOpen(true)}
          disabled={isPending}
        >
          This account isn&apos;t mine
        </Button>
        <p>
          <Link href="/sign-in" className="text-muted-foreground underline">
            Cancel
          </Link>
        </p>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Start fresh with {email}?</DialogTitle>
            <DialogDescription>
              This permanently deletes the existing account and everything in
              it, including its resumes and any subscription. A new account is
              then created with your {providerName} login. This can&apos;t be
              undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <LoadingButton
              variant="destructive"
              loading={isPending}
              onClick={onClaim}
            >
              Delete and continue
            </LoadingButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
