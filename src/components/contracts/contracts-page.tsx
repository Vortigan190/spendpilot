"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { ContractsTab } from "./contracts-tab";
import { QuotesTab } from "./quotes-tab";

type Tab = "contracts" | "quotes";

export function ContractsPage() {
  const t = useTranslations("contracts");
  const params = useSearchParams();
  const [tab, setTab] = useState<Tab>(params.get("tab") === "quotes" ? "quotes" : "contracts");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight">{t("title")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>
      <div role="group" className="inline-flex rounded-lg border bg-card p-0.5 text-sm">
        {(["contracts", "quotes"] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={tab === k}
            onClick={() => setTab(k)}
            className={cn(
              "rounded-md px-4 py-1.5 text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              tab === k && "bg-muted font-medium text-foreground",
            )}
          >
            {k === "contracts" ? t("tabContracts") : t("tabQuotes")}
          </button>
        ))}
      </div>
      {tab === "contracts" ? <ContractsTab /> : <QuotesTab />}
    </div>
  );
}
