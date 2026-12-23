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
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { deleteAccount } from "@/features/auth/actions"
import { deleteAccountSchema, DeleteAccountValues } from "@/lib/validation"
import { zodResolver } from "@hookform/resolvers/zod"
import { useTransition } from "react"
import { useForm } from "react-hook-form"

interface DeleteAccountDialogProps {
  open: boolean
  onOpenChangeAction: (open: boolean) => void
  hasPassword: boolean
  email: string
}

export default function DeleteAccountDialog({
  open,
  onOpenChangeAction,
  hasPassword,
  email,
}: DeleteAccountDialogProps) {
  const [isPending, startTransition] = useTransition()

  const form = useForm<DeleteAccountValues>({
    resolver: zodResolver(deleteAccountSchema),
    defaultValues: { confirmation: "" },
  })

  function onSubmit(values: DeleteAccountValues) {
    startTransition(async () => {
      const result = await deleteAccount(values.confirmation)
      if (result?.error) {
        form.setError("confirmation", { message: result.error })
      }
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        onOpenChangeAction(nextOpen)
        if (!nextOpen) form.reset()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete your account?</DialogTitle>
          <DialogDescription>
            This permanently deletes your account, all your resumes, and cancels
            any active subscription. This can&apos;t be undone.{" "}
            {hasPassword ? (
              "Enter your password to confirm."
            ) : (
              <>
                Type{" "}
                <span className="font-medium text-foreground">{email}</span> to
                confirm.
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3">
            <FormField
              control={form.control}
              name="confirmation"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="sr-only">
                    {hasPassword ? "Password" : "Email"}
                  </FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      type={hasPassword ? "password" : "text"}
                      autoComplete="off"
                      autoFocus
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChangeAction(false)}
              >
                Cancel
              </Button>
              <LoadingButton
                type="submit"
                variant="destructive"
                loading={isPending}
              >
                Delete account
              </LoadingButton>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
