"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { SubscriptionForm } from "@/components/subscriptions/subscription-form";
import { useTRPC } from "@/trpc/client";

export default function NewSubscriptionPage() {
  const trpc = useTRPC();
  const router = useRouter();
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
      <h1 className="text-2xl font-semibold">{t("new")}</h1>
      <p className="mt-1 mb-8 text-sm text-muted-foreground">{t("newSubtitle")}</p>
      <SubscriptionForm
        submitLabel={t("add")}
        pending={create.isPending}
        onSubmit={(data) => create.mutate(data)}
        onCancel={() => router.push("/subscriptions")}
      />
    </div>
  );
}
