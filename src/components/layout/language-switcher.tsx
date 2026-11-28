"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useLocale } from "next-intl";
import { setLocale } from "@/app/actions/locale";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LOCALE_LABEL, LOCALES } from "@/i18n/config";
import { cn } from "@/lib/utils";

/** Switches between Italian and English. The choice is kept in a cookie. */
export function LanguageSwitcher({ className }: { className?: string }) {
  const current = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function pick(locale: string) {
    if (locale === current) return;
    startTransition(async () => {
      await setLocale(locale);
      router.refresh();
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Language: ${LOCALE_LABEL[current as "it"] ?? current}`}
        disabled={pending}
        className={cn(
          "num flex h-9 min-w-9 shrink-0 items-center justify-center rounded-md border border-input bg-card px-2.5 text-[0.8125rem] font-medium text-card-foreground uppercase outline-none hover:border-rule focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50 md:h-10 md:min-w-10 md:px-3",
          className,
        )}
      >
        {current}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {LOCALES.map((locale) => (
          <DropdownMenuItem key={locale} onClick={() => pick(locale)} className={cn(locale === current && "font-semibold")}>
            {LOCALE_LABEL[locale]}
            {locale === current && <span className="ml-auto text-xs text-muted-foreground">✓</span>}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
