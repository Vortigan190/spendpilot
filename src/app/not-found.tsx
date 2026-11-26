import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Logo } from "@/components/layout/logo";
import { buttonVariants } from "@/components/ui/button";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("errors"))("notFoundTitle") };
}

export default async function NotFound() {
  const t = await getTranslations("errors");
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-20 text-center">
      <Link href="/" className="mb-10">
        <Logo />
      </Link>
      <p className="num text-sm text-primary">404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">{t("notFoundHeading")}</h1>
      <p className="mt-3 max-w-md text-muted-foreground">{t("notFoundBody")}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/dashboard" className={buttonVariants()}>
          {t("goDashboard")}
        </Link>
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          {t("homepage")}
        </Link>
      </div>
    </main>
  );
}
