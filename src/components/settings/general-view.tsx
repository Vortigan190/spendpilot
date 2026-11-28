"use client";

import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganization } from "@/hooks/use-organization";
import { CURRENCIES, type Currency } from "@/lib/fx";
import { useTRPC } from "@/trpc/client";

/** Workspace-wide choices. For now: the currency totals are shown in. */
export function GeneralView() {
  const trpc = useTRPC();
  const t = useTranslations("general");
  const router = useRouter();
  const queryClient = useQueryClient();
  const { org, isAdmin } = useOrganization();
  const setCurrency = useMutation(
    trpc.organization.setCurrency.mutationOptions({
      onSuccess: (r) => {
        toast.success(t("currencySaved", { currency: r.currency }));
        queryClient.invalidateQueries();
        router.refresh();
      },
      onError: (e) => toast.error(e.message),
    }),
  );

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">{t("title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {!org ? (
        <Skeleton className="h-32 w-full rounded-xl" />
      ) : (
        <section className="panel space-y-3 p-5">
          <div className="space-y-1.5">
            <Label htmlFor="org-currency">{t("currency")}</Label>
            <NativeSelect
              id="org-currency"
              className="w-40"
              value={org.currency}
              disabled={!isAdmin || setCurrency.isPending}
              onChange={(e) => setCurrency.mutate({ currency: e.target.value as Currency })}
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c} · {t(`name_${c}`)}
                </option>
              ))}
            </NativeSelect>
          </div>
          <p className="text-sm text-pretty text-muted-foreground">{t("currencyHelp")}</p>
          {!isAdmin && <p className="text-sm text-muted-foreground">{t("adminOnly")}</p>}
        </section>
      )}
    </div>
  );
}
