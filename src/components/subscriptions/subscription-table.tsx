"use client";

import Link from "next/link";
import { NativeSelect } from "@/components/ui/native-select";
import { CYCLE_SHORT, formatDate, formatMoney, relativeDays } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { CategoryDTO, MemberDTO, SubscriptionDTO } from "@/types";
import { StatusBadge } from "./status-badge";
import { SubscriptionLogo } from "./subscription-logo";

interface Props {
  rows: SubscriptionDTO[];
  selected: Set<string>;
  onToggle: (id: string) => void;
  onToggleAll: () => void;
  canEdit: boolean;
  /** Team ownership is a paid feature. */
  canAssignOwners: boolean;
  categories: CategoryDTO[];
  members: Pick<MemberDTO, "id" | "name" | "email">[];
  onInlineChange: (id: string, patch: { categoryId?: string | null; ownerId?: string | null }) => void;
}

function renewalClass(date: Date | null) {
  if (!date) return "text-muted-foreground";
  const days = (new Date(date).getTime() - Date.now()) / 86_400_000;
  return days <= 7 ? "font-medium text-danger" : days <= 30 ? "text-amber-600 dark:text-warning" : "";
}

export function SubscriptionTable(p: Props) {
  const allSelected = p.rows.length > 0 && p.rows.every((r) => p.selected.has(r.id));
  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full min-w-[760px] text-sm">
        <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
          <tr>
            {p.canEdit && (
              <th className="w-10 px-3 py-2.5">
                <input type="checkbox" aria-label="Select all" checked={allSelected} onChange={p.onToggleAll} className="size-4 accent-primary" />
              </th>
            )}
            <th className="px-3 py-2.5 font-medium">Subscription</th>
            <th className="px-3 py-2.5 font-medium">Category</th>
            <th className="px-3 py-2.5 font-medium">Owner</th>
            <th className="px-3 py-2.5 text-right font-medium">Cost</th>
            <th className="px-3 py-2.5 font-medium">Renews</th>
            <th className="px-3 py-2.5 font-medium">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {p.rows.map((s) => (
            <tr key={s.id} className={cn("hover:bg-muted/40", p.selected.has(s.id) && "bg-accent/40")}>
              {p.canEdit && (
                <td className="px-3 py-2">
                  <input type="checkbox" aria-label={`Select ${s.name}`} checked={p.selected.has(s.id)} onChange={() => p.onToggle(s.id)} className="size-4 accent-primary" />
                </td>
              )}
              <td className="px-3 py-2">
                <Link href={`/subscriptions/${s.id}`} className="flex items-center gap-3 font-medium hover:text-primary">
                  <SubscriptionLogo name={s.name} logoUrl={s.logoUrl} />
                  <span className="truncate">{s.name}</span>
                </Link>
              </td>
              <td className="px-3 py-2">
                {p.canEdit ? (
                  <NativeSelect
                    aria-label={`Category for ${s.name}`}
                    value={s.categoryId ?? ""}
                    onChange={(e) => p.onInlineChange(s.id, { categoryId: e.target.value || null })}
                    className="w-40"
                  >
                    <option value="">Uncategorized</option>
                    {p.categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </NativeSelect>
                ) : (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full" style={{ background: s.categoryColor ?? "#94a3b8" }} />
                    {s.categoryName ?? "Uncategorized"}
                  </span>
                )}
              </td>
              <td className="px-3 py-2">
                {p.canEdit && p.canAssignOwners ? (
                  <NativeSelect
                    aria-label={`Owner for ${s.name}`}
                    value={s.ownerId ?? ""}
                    onChange={(e) => p.onInlineChange(s.id, { ownerId: e.target.value || null })}
                    className={cn("w-36", !s.ownerId && "[&_select]:border-warning/60")}
                  >
                    <option value="">No owner</option>
                    {p.members.map((m) => (
                      <option key={m.id} value={m.id}>{m.name ?? m.email}</option>
                    ))}
                  </NativeSelect>
                ) : (
                  s.ownerName ?? <span className="text-muted-foreground">No owner</span>
                )}
              </td>
              <td className="px-3 py-2 text-right whitespace-nowrap">
                <span className="num font-medium">{formatMoney(s.amount, s.currency, { cents: true })}</span>
                <span className="text-xs text-muted-foreground">{CYCLE_SHORT[s.billingCycle]}</span>
              </td>
              <td className={cn("px-3 py-2 whitespace-nowrap", renewalClass(s.nextRenewalDate))}>
                {s.nextRenewalDate ? (
                  <span title={formatDate(s.nextRenewalDate, true)}>{relativeDays(s.nextRenewalDate)}</span>
                ) : (
                  "—"
                )}
              </td>
              <td className="px-3 py-2">
                <StatusBadge status={s.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SubscriptionCards({ rows }: { rows: SubscriptionDTO[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map((s) => (
        <li key={s.id}>
          <Link href={`/subscriptions/${s.id}`} className="block h-full rounded-xl border bg-card p-4 transition-shadow hover:shadow-md">
            <div className="flex items-start gap-3">
              <SubscriptionLogo name={s.name} logoUrl={s.logoUrl} className="size-10" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{s.name}</p>
                <p className="truncate text-xs text-muted-foreground">{s.categoryName ?? "Uncategorized"}</p>
              </div>
              <StatusBadge status={s.status} />
            </div>
            <div className="mt-4 flex items-end justify-between">
              <p>
                <span className="num text-lg font-semibold">{formatMoney(s.amount, s.currency, { cents: true })}</span>
                <span className="text-xs text-muted-foreground">{CYCLE_SHORT[s.billingCycle]}</span>
              </p>
              <p className={cn("text-xs", renewalClass(s.nextRenewalDate))}>
                {s.nextRenewalDate ? `Renews ${relativeDays(s.nextRenewalDate)}` : "No renewal date"}
              </p>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{s.ownerName ?? "No owner"}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
