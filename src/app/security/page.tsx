import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, CreditCard, FileLock2, Globe, KeyRound, MailCheck, Sparkles, UsersRound } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-header";
import { btn, btnSolid, label, wrap } from "@/components/marketing/styles";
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

export default async function SecurityPage() {
  const t = await getTranslations("securityPage");
  return (
    <div className="force-light flex flex-1 flex-col overflow-x-clip bg-card text-foreground">
      <SiteHeader />
      <main className="flex-1">
        <section className="bg-night text-white">
          <div className={cn(wrap, "flex flex-col gap-5 py-16 md:py-24")}>
            <p className={cn(label, "text-brass")}>{t("eyebrow")}</p>
            <h1 className="max-w-[50rem] text-[clamp(2.5rem,5vw,4.125rem)]">{t("title")}</h1>
            <p className="max-w-xl text-lg leading-[1.6] text-pretty text-ink-muted">{t("intro")}</p>
          </div>
        </section>

        <section className="bg-card">
          <div className={cn(wrap, "py-16 md:py-24")}>
            <dl className="border-t-2 border-rule">
              {SECTIONS.map((s) => (
                <div key={s.key} className="grid gap-x-14 gap-y-3 border-b border-line py-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
                  <dt className="flex items-start gap-3.5">
                    <s.icon className="mt-1 size-5 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="display text-2xl">{t(`${s.key}Title`)}</span>
                  </dt>
                  <dd className="space-y-3 leading-[1.6] text-pretty text-body">
                    {s.paragraphs.map((p) => (
                      <p key={p}>{t(p)}</p>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-10">
              <Link href="/pricing" className={cn(btn, btnSolid)}>
                {t("cta")} <ArrowRight className="size-4" aria-hidden />
              </Link>
            </p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
