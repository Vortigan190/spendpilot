import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { cn } from "@/lib/utils";
import { wrap } from "./styles";

/**
 * The bar at the top of the public pages. On the landing it sits on the hero's
 * colour (`overlay`); elsewhere it is a paper bar with a thick rule under it.
 */
export async function SiteHeader({ overlay = false }: { overlay?: boolean }) {
  const t = await getTranslations("landing");
  const links = [
    { href: "/#demo", label: t("navDemo") },
    { href: "/#features", label: t("navFeatures") },
    { href: "/#calc", label: t("navCalc") },
    { href: "/pricing", label: t("navPricing") },
  ];
  return (
    <header className={cn("relative z-40 text-ink", !overlay && "border-b-[3px] border-ink bg-paper")}>
      <div className={cn(wrap, "flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-4 md:py-5")}>
        <Link
          href="/"
          className="display rounded-md text-[1.875rem] outline-none focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ink"
        >
          SpendPilot
        </Link>
        <nav
          aria-label={t("footerNav")}
          className="hidden items-center gap-1 rounded-full border-[3px] border-ink bg-white p-1.5 text-[0.9375rem] font-semibold lg:flex"
        >
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="rounded-full px-3.5 py-2 outline-none transition-colors hover:bg-butter focus-visible:outline-3 focus-visible:outline-ink"
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <LanguageSwitcher className="bg-white text-ink [--line:#14091f] [--pop:#14091f]" />
          <Link
            href="/sign-in"
            className="press-sm flex h-9 items-center rounded-full bg-white px-3 text-[0.9375rem] font-semibold [--line:#14091f] [--pop:#14091f] max-[359px]:hidden md:h-11 md:border-[3px] md:px-4"
          >
            {t("signIn")}
          </Link>
          <Link
            href="/sign-up"
            className={cn(
              "press-sm flex h-9 items-center rounded-full bg-ink px-4 text-[0.9375rem] font-semibold text-white [--line:#14091f] md:h-11 md:border-[3px] md:px-5",
              overlay ? "[--pop:#fff]" : "[--pop:#ff5a1f]",
            )}
          >
            {t("start")}
          </Link>
        </div>
      </div>
    </header>
  );
}

export async function SiteFooter() {
  const t = await getTranslations("landing");
  const site = [
    { href: "/#demo", label: t("navDemo") },
    { href: "/#features", label: t("navFeatures") },
    { href: "/#calc", label: t("navCalcLong") },
    { href: "/pricing", label: t("navPricing") },
    { href: "/security", label: t("navSecurity") },
    { href: "/#faq", label: t("navFaq") },
  ];
  const account = [
    { href: "/sign-in", label: t("signIn") },
    { href: "/sign-up", label: t("start") },
  ];
  const link = "rounded outline-none underline-offset-4 hover:underline focus-visible:underline";
  return (
    <footer className="bg-night overflow-hidden text-white">
      <div className={cn(wrap, "flex flex-wrap justify-between gap-x-8 gap-y-5 pt-14 text-base")}>
        <nav aria-label={t("footerNav")} className="flex flex-wrap gap-x-7 gap-y-3">
          {site.map((l) => (
            <Link key={l.href} href={l.href} className={link}>
              {l.label}
            </Link>
          ))}
        </nav>
        <nav aria-label={t("footerAccount")} className="flex flex-wrap gap-x-7 gap-y-3">
          {account.map((l) => (
            <Link key={l.href} href={l.href} className={link}>
              {l.label}
            </Link>
          ))}
        </nav>
        <p className="eyebrow text-sm">{t("madeIn")}</p>
      </div>
      <p className={cn(wrap, "num pt-6 text-xs text-ink-muted")}>{t("rights", { year: String(new Date().getFullYear()) })}</p>
      <p
        aria-hidden
        className="display mt-10 -mb-[0.06em] text-center text-[clamp(4.25rem,19.5vw,18.75rem)] leading-[0.8] whitespace-nowrap text-sun [text-shadow:0.03em_0.03em_0_#ff3d8b]"
      >
        SpendPilot
      </p>
    </footer>
  );
}
