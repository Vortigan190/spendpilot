"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { NativeSelect } from "@/components/ui/native-select";
import { useFormat } from "@/i18n/use-format";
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
  return days <= 7 ? "font-semibold text-danger" : days <= 30 ? "font-medium text-warning" : "";
}

/** Pastel behind a category, picked from its name so it never changes. */
const CATEGORY_FILLS = [
  { pill: "bg-peach", select: "[&_select]:bg-peach" },
  { pill: "bg-lilac", select: "[&_select]:bg-lilac" },
  { pill: "bg-mint", select: "[&_select]:bg-mint" },
  { pill: "bg-rose", select: "[&_select]:bg-rose" },
  { pill: "bg-sun", select: "[&_select]:bg-sun" },
  { pill: "bg-sand", select: "[&_select]:bg-sand" },
] as const;
const NO_CATEGORY = { pill: "bg-white", select: "[&_select]:bg-white" } as const;
function categoryFill(name: string | null) {
  if (!name) return NO_CATEGORY;
  let sum = 0;
  for (const ch of name) sum += ch.codePointAt(0) ?? 0;
  return CATEGORY_FILLS[sum % CATEGORY_FILLS.length];
}

const GONE = new Set(["CANCELLED"]);

export function SubscriptionTable(p: Props) {
  const t = useTranslations("subs");
  const tcs = useTranslations("cycleShort");
  const f = useFormat();
  const allSelected = p.rows.length > 0 && p.rows.every((r) => p.selected.has(r.id));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] text-[0.9375rem]">
        <thead className="eyebrow bg-ink text-left text-white">
          <tr>
            {p.canEdit && (
              <th className="w-11 py-3.5 pr-1 pl-4">
                <input
                  type="checkbox"
                  aria-label={t("selectAll")}
                  checked={allSelected}
                  onChange={p.onToggleAll}
                  className="size-[1.125rem] accent-primary"
                />
              </th>
            )}
            <th className="px-3 py-3.5 font-semibold first:pl-5">{t("name")}</th>
            <th className="px-3 py-3.5 font-semibold">{t("category")}</th>
            <th className="px-3 py-3.5 font-semibold">{t("owner")}</th>
            <th className="px-3 py-3.5 font-semibold">{t("renews")}</th>
            <th className="px-3 py-3.5 text-right font-semibold">{t("amount")}</th>
            <th className="py-3.5 pr-5 pl-3 font-semibold">{t("statusLabel")}</th>
          </tr>
        </thead>
        <tbody>
          {p.rows.map((s) => (
            <tr
              key={s.id}
              className={cn("border-b-2 border-line transition-colors last:border-b-0 hover:bg-accent", p.selected.has(s.id) && "bg-accent")}
            >
              {p.canEdit && (
                <td className="py-2.5 pr-1 pl-4">
                  <input
                    type="checkbox"
                    aria-label={t("select", { name: s.name })}
                    checked={p.selected.has(s.id)}
                    onChange={() => p.onToggle(s.id)}
                    className="size-[1.125rem] accent-primary"
                  />
                </td>
              )}
              <td className="px-3 py-2.5 first:pl-5">
                <Link href={`/subscriptions/${s.id}`} className="flex items-center gap-3 font-semibold hover:underline">
                  <SubscriptionLogo name={s.name} logoUrl={s.logoUrl} />
                  <span className={cn("truncate", GONE.has(s.status) && "text-muted-foreground line-through")}>{s.name}</span>
                </Link>
              </td>
              <td className="px-3 py-2.5">
                {p.canEdit ? (
                  <NativeSelect
                    quiet
                    aria-label={`${t("category")} — ${s.name}`}
                    value={s.categoryId ?? ""}
                    onChange={(e) => p.onInlineChange(s.id, { categoryId: e.target.value || null })}
                    className={cn("w-40 [&_select]:text-ink [&_svg]:text-ink", categoryFill(s.categoryName).select)}
                  >
                    <option value="">{t("uncategorized")}</option>
                    {p.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </NativeSelect>
                ) : (
                  <span className={cn("stamp", categoryFill(s.categoryName).pill)}>{s.categoryName ?? t("uncategorized")}</span>
                )}
              </td>
              <td className="px-3 py-2.5">
                {p.canEdit && p.canAssignOwners ? (
                  <NativeSelect
                    quiet
                    aria-label={`${t("owner")} — ${s.name}`}
                    value={s.ownerId ?? ""}
                    onChange={(e) => p.onInlineChange(s.id, { ownerId: e.target.value || null })}
                    className={cn("w-40", !s.ownerId && "[&_select]:font-semibold [&_select]:text-danger")}
                  >
                    <option value="">{t("noOwner")}</option>
                    {p.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name ?? m.email}
                      </option>
                    ))}
                  </NativeSelect>
                ) : (
                  (s.ownerName ?? <span className="font-semibold text-danger">{t("noOwner")}</span>)
                )}
              </td>
              <td className={cn("num px-3 py-2.5 text-sm whitespace-nowrap", renewalClass(s.nextRenewalDate))}>
                {s.nextRenewalDate ? (
                  <span title={f.day(s.nextRenewalDate, true)}>{f.relativeDays(s.nextRenewalDate)}</span>
                ) : (
                  "—"
                )}
              </td>
              <td className="px-3 py-2.5 text-right whitespace-nowrap">
                <span className="num font-semibold">{f.money(s.amount, s.currency, { cents: true })}</span>
                <span className="num text-xs text-muted-foreground">{tcs(s.billingCycle)}</span>
              </td>
              <td className="py-2.5 pr-5 pl-3">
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
  const t = useTranslations("subs");
  const tcs = useTranslations("cycleShort");
  const f = useFormat();
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map((s) => (
        <li key={s.id}>
          <Link
            href={`/subscriptions/${s.id}`}
            className="pop block h-full bg-card p-4"
          >
            <div className="flex items-start gap-3">
              <SubscriptionLogo name={s.name} logoUrl={s.logoUrl} className="size-10" />
              <div className="min-w-0 flex-1">
                <p className={cn("truncate font-semibold", GONE.has(s.status) && "text-muted-foreground line-through")}>{s.name}</p>
                <p className="truncate text-xs text-muted-foreground">{s.categoryName ?? t("uncategorized")}</p>
              </div>
              <StatusBadge status={s.status} />
            </div>
            <div className="mt-4 flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
              <p className="whitespace-nowrap">
                <span className="figure text-xl font-medium">{f.money(s.amount, s.currency, { cents: true })}</span>
                <span className="text-xs text-muted-foreground">{tcs(s.billingCycle)}</span>
              </p>
              <p className={cn("text-xs", renewalClass(s.nextRenewalDate))}>
                {s.nextRenewalDate ? `${t("renews")} ${f.relativeDays(s.nextRenewalDate)}` : "—"}
              </p>
            </div>
            <p className={cn("mt-2 text-xs", s.ownerName ? "text-muted-foreground" : "font-semibold text-danger")}>{s.ownerName ?? t("noOwner")}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
