"use client";

import { useTranslations } from "next-intl";
import { LayoutGrid, List, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import { SUBSCRIPTION_STATUSES, type CategoryDTO, type MemberDTO, type SubscriptionStatus } from "@/types";

export interface Filters {
  search: string;
  categoryId: string;
  status: SubscriptionStatus | "";
  ownerId: string;
}

export type View = "table" | "cards";

interface Props {
  value: Filters;
  onChange: (f: Filters) => void;
  view: View;
  onViewChange: (v: View) => void;
  categories: CategoryDTO[];
  members: Pick<MemberDTO, "id" | "name" | "email">[];
}

export function SubscriptionFilters({ value, onChange, view, onViewChange, categories, members }: Props) {
  const t = useTranslations("subs");
  const ts = useTranslations("status");
  const set = (patch: Partial<Filters>) => onChange({ ...value, ...patch });
  return (
    <div className="flex flex-col gap-2 xl:flex-row xl:items-center">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-foreground" />
        <Input
          type="search"
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchPlaceholder")}
          value={value.search}
          onChange={(e) => set({ search: e.target.value })}
          className="pl-10"
        />
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 xl:flex">
        <NativeSelect
          aria-label={t("category")}
          value={value.categoryId}
          onChange={(e) => set({ categoryId: e.target.value })}
          className="xl:w-52"
        >
          <option value="">{t("allCategories")}</option>
          <option value="none">{t("uncategorized")}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label={t("statusLabel")}
          value={value.status}
          onChange={(e) => set({ status: e.target.value as Filters["status"] })}
          className="xl:w-44"
        >
          <option value="">{t("anyStatus")}</option>
          {SUBSCRIPTION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {ts(s)}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label={t("owner")}
          value={value.ownerId}
          onChange={(e) => set({ ownerId: e.target.value })}
          className="xl:w-52"
        >
          <option value="">{t("anyOwner")}</option>
          <option value="none">{t("noOwner")}</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name ?? m.email}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="hidden shrink-0 sm:flex" role="group" aria-label={t("view")}>
        {(["table", "cards"] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => onViewChange(v)}
            aria-pressed={view === v}
            className={cn(
              "flex h-10 items-center gap-2 border border-input px-3.5 text-[0.9375rem] font-medium outline-none first:rounded-l-md last:rounded-r-md last:border-l-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              view === v ? "border-primary bg-primary text-primary-foreground" : "bg-card text-card-foreground hover:bg-accent",
            )}
          >
            {v === "table" ? <List className="size-4" aria-hidden /> : <LayoutGrid className="size-4" aria-hidden />}
            {v === "table" ? t("list") : t("grid")}
          </button>
        ))}
      </div>
    </div>
  );
}
