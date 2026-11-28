import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, CreditCard, FileLock2, Globe, KeyRound, MailCheck, Sparkles, UsersRound } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-header";
import { bigButton, chip, popCard, wrap } from "@/components/marketing/styles";
import { cn } from "@/lib/utils";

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

const FILLS = ["bg-white", "bg-sun", "bg-rose", "bg-lilac", "bg-mint", "bg-peach", "bg-white"] as const;

export default async function SecurityPage() {
  const t = await getTranslations("securityPage");
  return (
    <div className="force-light flex flex-1 flex-col overflow-x-clip bg-paper text-ink">
      <SiteHeader />
      <main className="flex-1">
        <section className="bg-night relative text-white">
          <div aria-hidden className="gridlines pointer-events-none absolute inset-0" />
          <div className={`${wrap} relative py-16 md:py-24`}>
            <p>
              <span className={cn(chip, "border-white bg-white/10 text-white")}>{t("eyebrow")}</span>
            </p>
            <h1 className="mt-6 max-w-[62.5rem] text-[clamp(2.75rem,7vw,6.875rem)] leading-[0.88]">{t("title")}</h1>
            <p className="mt-6 max-w-xl text-xl leading-normal text-pretty text-ink-muted">{t("intro")}</p>
          </div>
        </section>

        <section className="dots">
          <div className={`${wrap} py-16 md:py-24`}>
            <dl className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {SECTIONS.map((s, i) => (
                <div key={s.key} className={cn(popCard, "flex flex-col gap-4 p-7 md:p-8", FILLS[i % FILLS.length])}>
                  <dt className="flex items-start gap-3.5">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-[0.875rem] border-2 border-ink bg-white">
                      <s.icon className="size-5" aria-hidden />
                    </span>
                    <span className="display text-[clamp(1.75rem,3vw,2.5rem)]">{t(`${s.key}Title`)}</span>
                  </dt>
                  <dd className="space-y-3 text-[1.0625rem] leading-normal text-pretty">
                    {s.paragraphs.map((p) => (
                      <p key={p}>{t(p)}</p>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-12">
              <Link href="/pricing" className={cn(bigButton, "bg-orange text-ink [--pop:#14091f]")}>
                {t("cta")} <ArrowRight className="size-5" aria-hidden />
              </Link>
            </p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
