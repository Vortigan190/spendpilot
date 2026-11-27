"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { SubscriptionForm, type SubscriptionPrefill } from "@/components/subscriptions/subscription-form";
import { useTRPC } from "@/trpc/client";

/** ?name=&amount=&currency=&cycle= : an approved purchase request arrives with its details filled in. */
function prefillFrom(params: { get(name: string): string | null }): SubscriptionPrefill | undefined {
  const name = params.get("name")?.trim().slice(0, 120);
  if (!name) return undefined;
  const amount = Number(params.get("amount"));
  const currency = params.get("currency") ?? "";
  const cycle = params.get("cycle");
  return {
    name,
    amount: Number.isFinite(amount) && amount > 0 ? amount : undefined,
    currency: /^[A-Za-z]{3}$/.test(currency) ? currency.toUpperCase() : undefined,
    billingCycle: cycle === "MONTHLY" || cycle === "ANNUAL" ? cycle : undefined,
  };
}

export default function NewSubscriptionPage() {
  const trpc = useTRPC();
  const router = useRouter();
  const prefill = prefillFrom(useSearchParams());
  const t = useTranslations("subs");
  const queryClient = useQueryClient();
  const create = useMutation(
    trpc.subscription.create.mutationOptions({
      onSuccess: (sub) => {
        queryClient.invalidateQueries(trpc.subscription.pathFilter());
        toast.success(t("added", { name: sub.name }));
        router.push(`/subscriptions/${sub.id}`);
      },
      onError: (e) => toast.error(e.message),
    }),
  );

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/subscriptions" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {t("title")}
      </Link>
      <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">{t("new")}</h1>
      <p className="mt-1 mb-8 text-sm text-muted-foreground">{t("newSubtitle")}</p>
      <SubscriptionForm
        prefill={prefill}
        submitLabel={t("add")}
        pending={create.isPending}
        onSubmit={(data) => create.mutate(data)}
        onCancel={() => router.push("/subscriptions")}
      />
    </div>
  );
}
