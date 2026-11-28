"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Building2, ClipboardCheck, CornerDownLeft, CreditCard, FileSignature, type LucideIcon, Plus, Receipt, Search, UserRound } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useOrganization } from "@/hooks/use-organization";
import { useFormat } from "@/i18n/use-format";
import { cn } from "@/lib/utils";
import { useTRPC } from "@/trpc/client";
import { NAV_ITEMS } from "./nav-items";

/** Any button can open the quick search: `openSearch()`. */
const OPEN_EVENT = "spendpilot:search";
export const openSearch = () => window.dispatchEvent(new Event(OPEN_EVENT));

interface Row {
  id: string;
  group: "actions" | "pages" | "subscriptions" | "suppliers" | "expenses" | "contracts" | "people";
  icon: LucideIcon;
  title: string;
  hint?: string;
  trailing?: string;
  href: string;
}

const GROUP_ORDER: Row["group"][] = ["actions", "subscriptions", "suppliers", "expenses", "contracts", "people", "pages"];

/** Lowercase, without accents: "Società" matches "societa". */
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return debounced;
}

/**
 * Quick search over the whole workspace, opened with Ctrl/⌘ K or from the
 * header. Pages and actions are matched here; records come from the server
 * once two letters are typed.
 */
export function CommandPalette() {
  const trpc = useTRPC();
  const router = useRouter();
  const t = useTranslations("search");
  const tn = useTranslations("nav");
  const f = useFormat();
  const { canEdit, can } = useOrganization();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);

  const q = text.trim();
  const debounced = useDebounced(q, 180);
  const searching = debounced.length >= 2;
  const found = useQuery(trpc.search.global.queryOptions({ q: debounced }, { enabled: open && searching, placeholderData: keepPreviousData }));

  const rows = useMemo<Row[]>(() => {
    const needle = fold(q);
    const matches = (label: string) => !needle || fold(label).includes(needle);
    const out: Row[] = [];

    const actions: Row[] = [];
    if (canEdit) {
      actions.push({ id: "a-sub", group: "actions", icon: Plus, title: t("actionAddSubscription"), href: "/subscriptions/new" });
      actions.push({ id: "a-exp", group: "actions", icon: Plus, title: t("actionAddExpense"), href: "/expenses?new=1" });
    }
    if (can("requests")) actions.push({ id: "a-req", group: "actions", icon: ClipboardCheck, title: t("actionNewRequest"), href: "/requests?new=1" });
    out.push(...actions.filter((a) => matches(a.title)));

    if (searching && found.data) {
      const d = found.data;
      for (const s of d.subscriptions) {
        out.push({ id: `s-${s.id}`, group: "subscriptions", icon: CreditCard, title: s.name, trailing: f.money(s.amount, s.currency, { cents: true }), href: `/subscriptions/${s.id}` });
      }
      for (const s of d.suppliers) {
        out.push({ id: `f-${s.id}`, group: "suppliers", icon: Building2, title: s.name, hint: s.vatNumber ?? t("supplierHint"), href: `/expenses?supplier=${s.id}` });
      }
      for (const e of d.expenses) {
        out.push({
          id: `e-${e.id}`,
          group: "expenses",
          icon: Receipt,
          title: e.description,
          hint: [f.day(e.expenseDate), e.supplierName].filter(Boolean).join(" · "),
          trailing: f.money(e.amount, e.currency, { cents: true }),
          href: `/expenses?q=${encodeURIComponent(e.description)}`,
        });
      }
      for (const c of d.contracts) {
        out.push({ id: `c-${c.id}`, group: "contracts", icon: FileSignature, title: c.title, hint: c.supplierName ?? undefined, href: "/contracts" });
      }
      for (const m of d.members) {
        out.push({ id: `m-${m.id}`, group: "people", icon: UserRound, title: m.name ?? m.email, hint: m.name ? m.email : undefined, href: `/team/${m.id}` });
      }
    }

    for (const item of NAV_ITEMS) {
      if (item.soon) continue;
      const label = tn(item.key);
      if (matches(label)) out.push({ id: `p-${item.href}`, group: "pages", icon: item.icon, title: label, href: item.href });
    }
    return out.sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group));
  }, [q, searching, found.data, canEdit, can, t, tn, f]);

  // The highlighted row never points past the end of a shorter list.
  const index = Math.min(active, Math.max(0, rows.length - 1));

  function go(row: Row | undefined) {
    if (!row) return;
    setOpen(false);
    router.push(row.href);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = rows.length ? (index + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length : 0;
      setActive(next);
      listRef.current?.querySelector(`[data-index="${next}"]`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(rows[index]);
    }
  }

  const waiting = searching && found.isFetching && !found.data;
  const nothing = searching && !found.isFetching && rows.length === 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setText("");
          setActive(0);
        }
      }}
    >
      <DialogContent showCloseButton={false} className="top-[12vh] translate-y-0 gap-0 overflow-hidden p-0 shadow-raised sm:max-w-xl">
        <DialogTitle className="sr-only">{t("title")}</DialogTitle>
        <DialogDescription className="sr-only">{t("description")}</DialogDescription>
        <div className="flex items-center gap-3 border-b-2 px-4">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <input
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder={t("placeholder")}
            aria-label={t("title")}
            role="combobox"
            aria-expanded
            aria-controls="command-results"
            aria-activedescendant={rows[index] ? `cmd-${rows[index].id}` : undefined}
            autoComplete="off"
            spellCheck={false}
            className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-sm"
          />
        </div>

        <ul ref={listRef} id="command-results" role="listbox" aria-label={t("title")} className="max-h-[min(24rem,55vh)] overflow-y-auto p-1.5">
          {rows.map((row, i) => {
            const first = i === 0 || rows[i - 1].group !== row.group;
            const Icon = row.icon;
            return (
              <li key={row.id} role="presentation">
                {first && <p className="eyebrow px-2.5 pt-2.5 pb-1 text-[10px] text-muted-foreground">{t(`group_${row.group}`)}</p>}
                <button
                  type="button"
                  id={`cmd-${row.id}`}
                  role="option"
                  aria-selected={i === index}
                  data-index={i}
                  onMouseMove={() => setActive(i)}
                  onClick={() => go(row)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left text-sm outline-none",
                    i === index ? "bg-accent text-accent-foreground" : "text-foreground",
                  )}
                >
                  <Icon className={cn("size-4 shrink-0", i === index ? "text-link" : "text-muted-foreground")} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{row.title}</span>
                    {row.hint && <span className="block truncate text-xs text-muted-foreground">{row.hint}</span>}
                  </span>
                  {row.trailing && <span className="num shrink-0 text-xs text-muted-foreground">{row.trailing}</span>}
                  {i === index && <CornerDownLeft className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />}
                </button>
              </li>
            );
          })}
          {waiting && <li className="px-3 py-6 text-center text-sm text-muted-foreground">{t("searching")}</li>}
          {nothing && <li className="px-3 py-6 text-center text-sm text-muted-foreground">{t("empty", { q })}</li>}
        </ul>

        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t-2 bg-muted/50 px-4 py-2 text-[11px] text-muted-foreground">
          {q.length < 2 ? <span>{t("hintType")}</span> : <span>{t("hintKeys")}</span>}
        </p>
      </DialogContent>
    </Dialog>
  );
}
