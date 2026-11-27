import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, CreditCard, FileLock2, Globe, KeyRound, MailCheck, Sparkles, UsersRound } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-header";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("securityPage");
  return { title: t("metaTitle"), description: t("metaDescription") };
}

/** Each section: its icon and the message keys of its paragraphs. Only things the code actually does. */
const SECTIONS = [
  { key: "s1", icon: MailCheck, paragraphs: ["s1a", "s1b"] },
  { key: "ai", icon: Sparkles, paragraphs: ["aiA", "aiB"] },
  { key: "s2", icon: KeyRound, paragraphs: ["s2a", "s2b"] },
  { key: "s3", icon: UsersRound, paragraphs: ["s3a", "s3b"] },
  { key: "s4", icon: FileLock2, paragraphs: ["s4a"] },
  { key: "s5", icon: CreditCard, paragraphs: ["s5a"] },
  { key: "s6", icon: Globe, paragraphs: ["s6a"] },
] as const;

export default async function SecurityPage() {
  const t = await getTranslations("securityPage");
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="flex-1">
        <section className="relative overflow-hidden bg-ink text-ink-foreground">
          <div aria-hidden className="guilloche-field pointer-events-none absolute inset-0 text-brass/[0.09]" />
          <div aria-hidden className="guilloche-rosette pointer-events-none absolute -top-40 -right-36 size-[38rem] text-brass/25" />
          <div className="relative mx-auto max-w-6xl px-4 py-16 md:px-8 md:py-24">
            <p className="eyebrow text-brass">{t("eyebrow")}</p>
            <h1 className="mt-4 max-w-3xl text-4xl leading-[1.05] font-medium tracking-[-0.02em] text-balance sm:text-6xl">{t("title")}</h1>
            <p className="mt-5 max-w-xl text-lg text-pretty text-ink-muted">{t("intro")}</p>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-16 md:px-8 md:py-20">
          <dl className="panel divide-y overflow-hidden">
            {SECTIONS.map((s) => (
              <div key={s.key} className="grid gap-x-10 gap-y-3 p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)] md:p-8">
                <dt className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                    <s.icon className="size-4" aria-hidden />
                  </span>
                  <span className="font-display text-xl leading-snug font-medium text-balance">{t(`${s.key}Title`)}</span>
                </dt>
                <dd className="space-y-3 text-pretty text-muted-foreground">
                  {s.paragraphs.map((p) => (
                    <p key={p}>{t(p)}</p>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
          <Link href="/pricing" className={buttonVariants({ className: "mt-8" })}>
            {t("cta")} <ArrowRight />
          </Link>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
