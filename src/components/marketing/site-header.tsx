import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { Logo } from "@/components/layout/logo";
import { buttonVariants } from "@/components/ui/button";

export async function SiteHeader() {
  const t = await getTranslations("marketing");
  const links = [
    { href: "/#product", label: t("product") },
    { href: "/#how", label: t("howItWorks") },
    { href: "/pricing", label: t("pricing") },
    { href: "/security", label: t("security") },
    { href: "/#faq", label: t("faq") },
  ];
  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-8 px-4 md:px-8">
        <Link href="/" aria-label={t("homeLabel")} className="rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <Logo />
        </Link>
        <nav aria-label={t("navMain")} className="hidden flex-1 items-center gap-6 text-sm text-muted-foreground lg:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded outline-none transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:underline">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <LanguageSwitcher />
          <Link href="/sign-in" className={buttonVariants({ variant: "ghost", className: "max-[359px]:hidden" })}>
            {t("signIn")}
          </Link>
          <Link href="/sign-up" className={buttonVariants()}>
            {t("getStarted")}
          </Link>
        </div>
      </div>
    </header>
  );
}

export async function SiteFooter() {
  const t = await getTranslations("marketing");
  const columns = [
    {
      title: t("footerProduct"),
      links: [
        { href: "/#product", label: t("product") },
        { href: "/#how", label: t("howItWorks") },
        { href: "/pricing", label: t("pricing") },
        { href: "/security", label: t("security") },
        { href: "/#faq", label: t("faq") },
      ],
    },
    {
      title: t("footerAccount"),
      links: [
        { href: "/sign-in", label: t("signIn") },
        { href: "/sign-up", label: t("footerCreate") },
      ],
    },
  ];
  return (
    <footer className="relative overflow-hidden bg-ink text-ink-foreground">
      <div aria-hidden className="guilloche-band pointer-events-none absolute inset-x-0 top-0 h-8 text-brass/25" />
      <div className="relative mx-auto max-w-6xl px-4 pt-20 pb-10 md:px-8">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Logo tone="ink" className="text-lg" />
            <p className="mt-4 max-w-sm text-sm text-pretty text-ink-muted">{t("footerTagline")}</p>
          </div>
          {columns.map((c) => (
            <nav key={c.title} aria-label={c.title}>
              <p className="eyebrow text-[10px] text-brass">{c.title}</p>
              <ul className="mt-4 space-y-2.5 text-sm">
                {c.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="rounded text-ink-muted outline-none transition-colors hover:text-ink-foreground focus-visible:text-ink-foreground focus-visible:underline">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <p className="mt-14 border-t border-white/10 pt-6 text-xs text-ink-muted">{t("footerRights", { year: String(new Date().getFullYear()) })}</p>
      </div>
    </footer>
  );
}
