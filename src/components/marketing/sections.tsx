import { getTranslations } from "next-intl/server";
import { Bell, HeartPulse, Inbox, LayoutDashboard, Scissors, Users } from "lucide-react";

export function SectionHeading({ eyebrow, title, intro }: { eyebrow: string; title: string; intro?: string }) {
  return (
    <div className="max-w-2xl">
      <p className="num text-xs tracking-[0.16em] text-primary uppercase">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-semibold tracking-[-0.025em] text-balance sm:text-4xl">{title}</h2>
      {intro && <p className="mt-4 text-lg text-pretty text-muted-foreground">{intro}</p>}
    </div>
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
    <section className="border-y bg-card">
      <div className="mx-auto max-w-6xl px-4 py-20 md:px-8">
        <SectionHeading eyebrow={t("problemEyebrow")} title={t("problemTitle")} intro={t("problemIntro")} />
        <dl className="mt-12 grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-3">
          {STATS.map((s) => (
            <div key={s.label} className="bg-card p-6">
              <dt className="sr-only">{t(s.label)}</dt>
              <dd className="num text-4xl font-semibold tracking-tight">{s.value}</dd>
              <dd className="mt-2 text-sm text-muted-foreground">{t(s.label)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

const STEPS = ["step1", "step2", "step3"] as const;

export async function HowItWorks() {
  const t = await getTranslations("marketing");
  return (
    <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-24 md:px-8">
      <SectionHeading eyebrow={t("howEyebrow")} title={t("howTitle")} />
      <ol className="mt-12 grid gap-8 md:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s} className="relative border-t-2 border-foreground pt-6">
            <div className="flex items-baseline justify-between">
              <span className="num text-sm font-medium">{t("step", { n: i + 1 })}</span>
              <span className="num text-xs text-muted-foreground">{t(`${s}Time`)}</span>
            </div>
            <h3 className="mt-3 text-xl font-semibold tracking-tight">{t(`${s}Title`)}</h3>
            <p className="mt-2 text-muted-foreground">{t(`${s}Body`)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

const FEATURES = [
  { icon: Inbox, key: "fScanner" },
  { icon: LayoutDashboard, key: "fDash" },
  { icon: Bell, key: "fAlerts" },
  { icon: Users, key: "fTeam" },
  { icon: HeartPulse, key: "fHealth" },
  { icon: Scissors, key: "fCancel" },
] as const;

export async function Features() {
  const t = await getTranslations("marketing");
  return (
    <section className="border-y bg-card">
      <div className="mx-auto max-w-6xl px-4 py-24 md:px-8">
        <SectionHeading eyebrow={t("featuresEyebrow")} title={t("featuresTitle")} />
        <ul className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <li key={f.key}>
              <span className="inline-flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <f.icon className="size-5" />
              </span>
              <h3 className="mt-4 font-semibold">{t(`${f.key}Title`)}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{t(`${f.key}Body`)}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
