import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, FileLock2, KeyRound, MailCheck, UsersRound } from "lucide-react";

export function SectionHeading({ eyebrow, title, intro, tone = "paper" }: { eyebrow: string; title: string; intro?: string; tone?: "paper" | "ink" }) {
  return (
    <div className="max-w-2xl">
      <p className={`eyebrow ${tone === "ink" ? "text-brass" : "text-primary"}`}>{eyebrow}</p>
      <h2 className="mt-3 font-display text-3xl leading-[1.1] font-medium tracking-[-0.015em] text-balance sm:text-[2.6rem]">{title}</h2>
      {intro && <p className={`mt-4 text-lg text-pretty ${tone === "ink" ? "text-ink-muted" : "text-muted-foreground"}`}>{intro}</p>}
    </div>
  );
}

const TRUST = ["trust1", "trust2", "trust3", "trust4"] as const;

/** Four plain facts under the hero, set like the small print at the foot of a statement. */
export async function TrustStrip() {
  const t = await getTranslations("marketing");
  return (
    <section aria-label={t("trustLabel")} className="border-b bg-card">
      <ul className="mx-auto grid max-w-6xl grid-cols-2 gap-px bg-border md:grid-cols-4">
        {TRUST.map((key) => (
          <li key={key} className="eyebrow flex items-center bg-card px-4 py-4 text-[10.5px] leading-snug text-muted-foreground md:px-8">
            {t(key)}
          </li>
        ))}
      </ul>
    </section>
  );
}

const STATS = [
  { value: "44", label: "stat1" },
  { value: "29%", label: "stat2" },
  { value: "73%", label: "stat3" },
] as const;

export async function Problem() {
  const t = await getTranslations("marketing");
  return (
    <section className="mx-auto max-w-6xl px-4 py-20 md:px-8 md:py-24">
      <SectionHeading eyebrow={t("problemEyebrow")} title={t("problemTitle")} intro={t("problemIntro")} />
      <dl className="panel mt-12 grid gap-px overflow-hidden bg-border sm:grid-cols-3">
        {STATS.map((s) => (
          <div key={s.label} className="bg-card p-6 md:p-8">
            <dt className="sr-only">{t(s.label)}</dt>
            <dd className="figure text-5xl font-medium md:text-6xl">{s.value}</dd>
            <dd className="mt-3 text-sm text-pretty text-muted-foreground">{t(s.label)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const STEPS = ["step1", "step2", "step3"] as const;

export async function HowItWorks() {
  const t = await getTranslations("marketing");
  return (
    <section id="how" className="scroll-mt-20 border-y bg-card">
      <div className="mx-auto max-w-6xl px-4 py-20 md:px-8 md:py-24">
        <SectionHeading eyebrow={t("howEyebrow")} title={t("howTitle")} />
        <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
          {STEPS.map((s, i) => (
            <li key={s} className="relative border-t-2 border-foreground pt-5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="eyebrow">{t("step", { n: i + 1 })}</span>
                <span className="eyebrow text-[10px] text-muted-foreground">{t(`${s}Time`)}</span>
              </div>
              <h3 className="mt-4 font-display text-2xl leading-tight font-medium">{t(`${s}Title`)}</h3>
              <p className="mt-2 text-pretty text-muted-foreground">{t(`${s}Body`)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const SECURITY = [
  { icon: MailCheck, key: "sec1" },
  { icon: KeyRound, key: "sec2" },
  { icon: UsersRound, key: "sec3" },
  { icon: FileLock2, key: "sec4" },
] as const;

/** The security band: ink, with the engraved field of a certificate behind it. */
export async function Security() {
  const t = await getTranslations("marketing");
  return (
    <section className="relative overflow-hidden bg-ink text-ink-foreground">
      <div aria-hidden className="guilloche-field pointer-events-none absolute inset-0 text-brass/[0.09]" />
      <div aria-hidden className="guilloche-rosette pointer-events-none absolute -right-40 -bottom-56 size-[40rem] text-brass/20" />
      <div className="relative mx-auto max-w-6xl px-4 py-20 md:px-8 md:py-24">
        <SectionHeading tone="ink" eyebrow={t("secEyebrow")} title={t("secTitle")} intro={t("secIntro")} />
        <ul className="mt-12 grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-4">
          {SECURITY.map((s) => (
            <li key={s.key} className="bg-ink/95 p-6">
              <s.icon className="size-5 text-brass" aria-hidden />
              <h3 className="mt-4 font-medium">{t(`${s.key}Title`)}</h3>
              <p className="mt-1.5 text-sm text-pretty text-ink-muted">{t(`${s.key}Body`)}</p>
            </li>
          ))}
        </ul>
        <Link
          href="/security"
          className="mt-8 inline-flex items-center gap-1.5 rounded text-sm font-medium text-brass underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brass"
        >
          {t("secLink")} <ArrowRight className="size-4" />
        </Link>
      </div>
    </section>
  );
}
