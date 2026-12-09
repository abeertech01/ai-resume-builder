"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Check } from "lucide-react";
import { Button } from "../ui/button";
import usePremiumModal from "@/hooks/usePremiumModal";
import { toast } from "sonner";
import { createCheckoutSession } from "./actions";
import { env } from "@/env";
import { cn } from "@/lib/utils";

const premiumFeatures = ["AI tools", "Up to 3 resumes"];
const premiumPlusFeatures = ["Infinite resumes", "Design Customizations"];

interface PremiumModalProps {
  // Anonymous visitors (building a resume without an account, see
  // AnonymousResumeEditor) can trigger this same modal. Checkout needs a
  // real account to attach the subscription to, so for them the buttons
  // below go to sign-up instead of Stripe — otherwise createCheckoutSession
  // would just throw "Unauthorized" and they'd see a generic error.
  isLoggedIn: boolean;
}

const PremiumModal = ({ isLoggedIn }: PremiumModalProps) => {
  const { open, minimumPlan, close } = usePremiumModal();

  // When only Premium Plus unlocks what the user tried to use, offering
  // plain Premium next to it would be misleading, so it's left out.
  const onlyPremiumPlus = minimumPlan === "premium_plus";

  const [loading, setLoading] = useState(false);

  async function handlePremiumClick(priceId: string) {
    try {
      setLoading(true);
      const redirectUrl = await createCheckoutSession(priceId);
      window.location.href = redirectUrl;
    } catch (error) {
      console.error(error);
      toast.error("Something went wrong. Please try again later.", {
        className: "bg-red-500 text-white",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(open) => {
        if (!loading && !open) {
          close();
        }
      }}
    >
      <DialogContent
        className={cn(
          "max-w-2xl dark:drop-shadow-lg dark:drop-shadow-neutral-800/80",
          onlyPremiumPlus && "sm:max-w-sm",
        )}
      >
        <DialogHeader>
          <DialogTitle>Resume Builder AI Premium</DialogTitle>
        </DialogHeader>
        <div className="space-y-6">
          <p>
            {!isLoggedIn
              ? "Create a free account first — you can subscribe right after signing up."
              : onlyPremiumPlus
                ? "This is only available on the Premium Plus plan."
                : "Get a premium subscription to unlock more features."}
          </p>
          <div className="flex">
            {!onlyPremiumPlus && (
              <>
                <div className="flex w-1/2 flex-col space-y-5">
                  <h3 className="text-center text-lg font-bold">Premium</h3>
                  <ul className="list-inside space-y-2">
                    {premiumFeatures.map((feature) => (
                      <li key={feature} className="flex items-center gap-2">
                        <Check className="size-4 text-green-500" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  {isLoggedIn ? (
                    <Button
                      onClick={() =>
                        handlePremiumClick(
                          env.NEXT_PUBLIC_STRIPE_PRICE_ID_PREMIUM_MONTHLY,
                        )
                      }
                      disabled={loading}
                    >
                      Get Premium
                    </Button>
                  ) : (
                    <Button asChild>
                      <Link href="/sign-up?from=editor">
                        Sign up to get Premium
                      </Link>
                    </Button>
                  )}
                </div>
                <div className="mx-6 border-l" />
              </>
            )}
            <div
              className={cn(
                "flex flex-col space-y-5",
                onlyPremiumPlus ? "w-full" : "w-1/2",
              )}
            >
              <h3 className="bg-gradient-to-r from-green-600 to-green-400 bg-clip-text text-center text-lg font-bold text-transparent">
                Premium Plus
              </h3>
              <ul className="list-inside space-y-2">
                {premiumPlusFeatures.map((feature) => (
                  <li key={feature} className="flex items-center gap-2">
                    <Check className="size-4 text-green-500" />
                    {feature}
                  </li>
                ))}
              </ul>
              {isLoggedIn ? (
                <Button
                  variant={"premium"}
                  onClick={() =>
                    handlePremiumClick(
                      env.NEXT_PUBLIC_STRIPE_PRICE_ID_PREMIUM_PLUS_MONTHLY,
                    )
                  }
                  disabled={loading}
                >
                  Get Premium Plus
                </Button>
              ) : (
                <Button asChild variant={"premium"}>
                  <Link href="/sign-up?from=editor">
                    Sign up to get Premium Plus
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default PremiumModal;
