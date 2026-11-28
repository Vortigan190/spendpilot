import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { Logo } from "@/components/layout/logo";
import { cn } from "@/lib/utils";
import { LegalLinks } from "./legal-links";
import { btn, btnSmall, btnSolid, label, wrap } from "./styles";

/** The top of the public pages: a midnight strip with two plain facts, then the name, the sections and the way in. */
export async function SiteHeader() {
  const t = await getTranslations("prospetto");
  const links = [
    { href: "/#moduli", label: t("navModules") },
    { href: "/#governo", label: t("navGov") },
    { href: "/pricing", label: t("navPlans") },
    { href: "/#domande", label: t("navFaq") },
  ];
  const link = "rounded-sm outline-none underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rule";
  return (
    <header>
      <div className="bg-ink text-white">
        <p className={cn(wrap, "eyebrow flex flex-wrap justify-between gap-x-4 gap-y-1 py-2 text-[0.75rem] text-brass")}>
          <span>{t("strip1")}</span>
          <span>{t("strip2")}</span>
        </p>
      </div>
      <div className="border-b border-line bg-card">
        <div className={cn(wrap, "flex flex-wrap items-center justify-between gap-x-5 gap-y-3 py-4 md:py-5")}>
          <Link href="/" className={link}>
            <Logo />
          </Link>
          <nav aria-label={t("navMain")} className="hidden gap-8 text-[0.9375rem] font-medium lg:flex">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className={link}>
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2.5">
            <LanguageSwitcher />
            <Link href="/sign-in" className={cn(link, "px-2 text-[0.9375rem] font-medium max-[359px]:hidden")}>
              {t("signIn")}
            </Link>
            <Link href="/sign-up" className={cn(btn, btnSmall, btnSolid)}>
              {t("start")}
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}

export async function SiteFooter() {
  const t = await getTranslations("prospetto");
  const links = [
    { href: "/#moduli", label: t("navModules") },
    { href: "/#governo", label: t("navGov") },
    { href: "/pricing", label: t("navPlans") },
    { href: "/security", label: t("navSecurity") },
    { href: "/#domande", label: t("navFaq") },
    { href: "/sign-in", label: t("signIn") },
  ];
  return (
    <footer className="bg-card">
      <div className={cn(wrap, "flex flex-wrap items-center justify-between gap-x-6 gap-y-4 py-9 text-[0.90625rem] text-body")}>
        <Logo className="text-xl text-foreground" />
        <nav aria-label={t("footerNav")} className="flex flex-wrap gap-x-6 gap-y-2">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-sm outline-none underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rule">
              {l.label}
            </Link>
          ))}
          <LegalLinks className="rounded-sm outline-none underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rule" />
        </nav>
        <span className={label}>{t("madeIn")}</span>
      </div>
      <p className={cn(wrap, "num border-t border-line py-4 text-xs text-muted-foreground")}>{t("rights", { year: String(new Date().getFullYear()) })}</p>
    </footer>
  );
}
