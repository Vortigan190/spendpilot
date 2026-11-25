"use client";

import { LayoutGrid, List, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { STATUS_LABEL } from "@/lib/formatters";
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
  const set = (patch: Partial<Filters>) => onChange({ ...value, ...patch });
  return (
    <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          placeholder="Search subscriptions"
          aria-label="Search subscriptions"
          value={value.search}
          onChange={(e) => set({ search: e.target.value })}
          className="pl-8"
        />
      </div>
      <div className="grid grid-cols-3 gap-2 lg:flex">
        <NativeSelect aria-label="Category" value={value.categoryId} onChange={(e) => set({ categoryId: e.target.value })} className="lg:w-44">
          <option value="">All categories</option>
          <option value="none">Uncategorized</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </NativeSelect>
        <NativeSelect aria-label="Status" value={value.status} onChange={(e) => set({ status: e.target.value as Filters["status"] })} className="lg:w-36">
          <option value="">Any status</option>
          {SUBSCRIPTION_STATUSES.map((s) => (
            <option key={s} value={s}>{STATUS_LABEL[s]}</option>
          ))}
        </NativeSelect>
        <NativeSelect aria-label="Owner" value={value.ownerId} onChange={(e) => set({ ownerId: e.target.value })} className="lg:w-40">
          <option value="">Any owner</option>
          <option value="none">No owner</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>{m.name ?? m.email}</option>
          ))}
        </NativeSelect>
      </div>
      <div className="hidden rounded-lg border p-0.5 sm:flex" role="group" aria-label="View">
        {(["table", "cards"] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => onViewChange(v)}
            aria-pressed={view === v}
            aria-label={v === "table" ? "Table view" : "Card view"}
            className={cn(
              "flex size-7 items-center justify-center rounded-md text-muted-foreground",
              view === v && "bg-muted text-foreground",
            )}
          >
            {v === "table" ? <List className="size-4" /> : <LayoutGrid className="size-4" />}
          </button>
        ))}
      </div>
    </div>
  );
}
