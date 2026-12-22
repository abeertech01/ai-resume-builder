"use client"

import { Button } from "@/components/ui/button"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { logIn } from "@/features/auth/actions"
import { logInSchema, LogInValues } from "@/lib/validation"
import { zodResolver } from "@hookform/resolvers/zod"
import Link from "next/link"
import { useState, useTransition } from "react"
import { useForm } from "react-hook-form"
import OAuthButtons from "../OAuthButtons"

interface SignInFormProps {
  redirectTo?: string
  initialError?: string
}

export default function SignInForm({
  redirectTo,
  initialError,
}: SignInFormProps) {
  const [error, setError] = useState<string | undefined>(initialError)
  const [isPending, startTransition] = useTransition()

  const form = useForm<LogInValues>({
    resolver: zodResolver(logInSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  })

  function onSubmit(values: LogInValues) {
    setError(undefined)
    startTransition(async () => {
      const result = await logIn(values, redirectTo)
      if (result?.error) setError(result.error)
    })
  }

  return (
    <div className="w-full max-w-md space-y-6">
      <div className="space-y-1.5 text-center">
        <h1 className="font-heading text-2xl font-semibold">Log in</h1>
        <p className="text-sm text-muted-foreground">
          Welcome back, enter your details
        </p>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <OAuthButtons />
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3">
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email</FormLabel>
                <FormControl>
                  <Input {...field} type="email" autoFocus />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Password</FormLabel>
                <FormControl>
                  <Input {...field} type="password" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <Button type="submit" className="w-full" disabled={isPending}>
            {isPending ? "Logging in..." : "Log in"}
          </Button>
        </form>
      </Form>
      <p className="text-center text-xs text-muted-foreground">
        Signed up with Google or GitHub? Use that button above.
      </p>
      <p className="text-center text-sm text-muted-foreground">
        Don&apos;t have an account?{" "}
        <Link href="/sign-up" className="underline">
          Sign up
        </Link>
      </p>
    </div>
  )
}
