import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { Logo } from "@/components/layout/logo";
import { buttonVariants } from "@/components/ui/button";

export async function SiteHeader() {
  const t = await getTranslations("marketing");
  return (
    <header className="sticky top-0 z-40 border-b border-transparent bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 md:px-8">
        <Link href="/" aria-label={t("homeLabel")}>
          <Logo />
        </Link>
        <nav aria-label={t("navMain")} className="hidden flex-1 items-center gap-6 text-sm text-muted-foreground md:flex">
          <Link href="/#how" className="hover:text-foreground">{t("howItWorks")}</Link>
          <Link href="/pricing" className="hover:text-foreground">{t("pricing")}</Link>
          <Link href="/#faq" className="hover:text-foreground">{t("faq")}</Link>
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
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-10 text-sm text-muted-foreground md:flex-row md:items-center md:px-8">
        <Logo className="text-foreground" />
        <p className="md:ml-4">{t("footerTagline")}</p>
        <nav aria-label={t("navFooter")} className="flex gap-5 md:ml-auto">
          <Link href="/pricing" className="hover:text-foreground">{t("pricing")}</Link>
          <Link href="/#faq" className="hover:text-foreground">{t("faq")}</Link>
          <Link href="/sign-in" className="hover:text-foreground">{t("signIn")}</Link>
        </nav>
      </div>
    </footer>
  );
}
