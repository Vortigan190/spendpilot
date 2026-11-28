import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight } from "lucide-react";
import { getFormat } from "@/i18n/server";
import { PLANS } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { CutDemo } from "./cut-demo";
import { Estimate } from "./estimate";
import { btn, btnSolid, label, title, wrap } from "./styles";

const FILLS = ["bg-sun", "bg-rose", "bg-lilac", "bg-mint", "bg-peach", "bg-butter"] as const;

/** Four plain figures on pastel cards, straight under the opening. */
export async function Figures() {
  const [t, f] = await Promise.all([getTranslations("prospetto"), getFormat()]);
  const cells = [
    { value: f.money(Math.min(...PLANS.map((p) => p.monthly)), "EUR"), text: t("fig1") },
    { value: "7 · 1", text: t("fig2") },
    { value: "5", text: t("fig3") },
    { value: "0", text: t("fig4") },
  ];
  return (
    <section className="bg-card">
      <dl className={cn(wrap, "grid grid-cols-1 gap-3 py-10 min-[380px]:grid-cols-2 sm:gap-4 lg:grid-cols-4")}>
        {cells.map((c, i) => (
          <div key={c.text} className={cn("pop flex flex-col-reverse justify-end gap-1.5 p-5", FILLS[i])}>
            <dt className="eyebrow text-ink">{c.text}</dt>
            <dd className="num text-[2.125rem] leading-none font-semibold text-ink">{c.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const MODULES = [1, 2, 3, 4, 5, 6] as const;

/** The six parts of the product, numbered like the chapters of a prospectus. */
export async function Modules() {
  const t = await getTranslations("prospetto");
  return (
    <section id="moduli" className="scroll-mt-6 bg-card">
      <div className={cn(wrap, "flex flex-col gap-10 pt-20 md:pt-24")}>
        <div className="flex max-w-[42.5rem] flex-col gap-3.5">
          <p className={label}>{t("modulesLabel")}</p>
          <h2 className={title}>{t("modulesTitle")}</h2>
        </div>
        <ol className="grid grid-cols-1 gap-x-14 border-t-2 border-rule md:grid-cols-2">
          {MODULES.map((n) => (
            <li key={n} className="flex gap-5 border-b border-line py-6">
              <span aria-hidden className={cn("num flex size-9 shrink-0 items-center justify-center rounded-lg border border-rule text-sm font-semibold text-ink", FILLS[n - 1])}>
                0{n}
              </span>
              <div>
                <h3 className="display text-2xl">{t(`mod${n}Title`)}</h3>
                <p className="mt-2 leading-[1.55] text-body">{t(`mod${n}Body`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const GOVERNANCE = [1, 2, 3, 4] as const;

/** Midnight section: who can see and change what, and what is kept. */
export async function Governance() {
  const t = await getTranslations("prospetto");
  return (
    <section id="governo" className="bg-night mt-20 scroll-mt-6 text-white md:mt-24">
      <div className={cn(wrap, "flex flex-wrap gap-14 py-20 md:py-24")}>
        <div className="flex min-w-0 flex-[1_1_22.5rem] flex-col gap-4">
          <p className={cn(label, "text-brass")}>{t("govLabel")}</p>
          <h2 className={title}>{t("govTitle")}</h2>
          <p className="max-w-[27.5rem] text-[1.0625rem] leading-[1.6] text-ink-muted">{t("govBody")}</p>
          <p className="mt-2">
            <Link
              href="/security"
              className="inline-flex items-center gap-2 rounded-sm font-medium underline underline-offset-4 outline-none hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              {t("govLink")} <ArrowRight className="size-4" aria-hidden />
            </Link>
          </p>
        </div>
        <dl className="min-w-0 flex-[1.4_1_30rem] border-t border-[#4a5a75]">
          {GOVERNANCE.map((n) => (
            <div key={n} className="border-b border-[#4a5a75] py-5">
              <dt className="display text-[1.375rem]">{t(`gov${n}Title`)}</dt>
              <dd className="mt-1.5 leading-[1.55] text-ink-muted">{t(`gov${n}Body`)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/** Six sample subscriptions to cancel, with the yearly saving beside them. */
export async function CutSection() {
  const t = await getTranslations("landing");
  return (
    <section id="demo" className="dots scroll-mt-6 border-y-[1.5px] border-rule bg-paper">
      <div className={cn(wrap, "flex flex-wrap items-center gap-12 py-16 md:py-24")}>
        <CutDemo>
          <p>
            <span className="stamp bg-rose px-3 py-1 text-xs">{t("demoChip")}</span>
          </p>
          <h2 className={title}>{t("demoTitle")}</h2>
          <p className="max-w-[28.75rem] text-lg leading-[1.6] text-body">{t("demoBody")}</p>
        </CutDemo>
      </div>
    </section>
  );
}

/** The estimate box: three sliders and the yearly figure. */
export function EstimateSection() {
  return (
    <section className="bg-card">
      <div className={cn(wrap, "pt-20 md:pt-24")}>
        <Estimate />
      </div>
    </section>
  );
}

const FAQ = [1, 2, 3, 4, 5, 6] as const;

/** Questions asked before signing up, each with a direct answer. */
export async function Faq() {
  const [t, f] = await Promise.all([getTranslations("prospetto"), getFormat()]);
  const amount = f.money(Math.min(...PLANS.map((p) => p.monthly)), "EUR");
  return (
    <section id="domande" className="scroll-mt-6 bg-card">
      <div className="mx-auto flex w-full max-w-[53.75rem] flex-col gap-7 px-5 py-20 md:px-10 md:py-24">
        <h2 className="display text-[clamp(1.875rem,3.4vw,2.625rem)]">{t("faqTitle")}</h2>
        <div className="border-t-2 border-rule">
          {FAQ.map((n) => (
            <details key={n} open={n === 1} className="group border-b border-line py-5">
              <summary className="display flex cursor-pointer list-none items-start justify-between gap-4 rounded-sm text-[1.375rem] outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rule [&::-webkit-details-marker]:hidden">
                {t(`q${n}`)}
                <span aria-hidden className="num shrink-0 text-xl leading-7 text-muted-foreground transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-2.5 max-w-[45rem] leading-[1.6] text-body">{t(`a${n}`, { amount })}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/** The close: one sentence and the way in. */
export async function Closing() {
  const [t, f] = await Promise.all([getTranslations("prospetto"), getFormat()]);
  const from = f.money(Math.min(...PLANS.map((p) => p.monthly)), "EUR");
  return (
    <section className="dots border-y-[1.5px] border-rule bg-sun">
      <div className={cn(wrap, "flex flex-wrap items-center justify-between gap-8 py-16 md:py-[4.5rem]")}>
        <h2 className={cn(title, "max-w-[40rem]")}>{t("closeTitle")}</h2>
        <Link href="/sign-up" className={cn(btn, btnSolid)}>
          {t("heroStart", { amount: from })}
        </Link>
      </div>
    </section>
  );
}

/** Heading block of a section on the public pages. */
export function SectionHeading({ eyebrow, title: text, intro, tone = "paper" }: { eyebrow: string; title: string; intro?: string; tone?: "paper" | "ink" }) {
  return (
    <div className="flex max-w-[42.5rem] flex-col gap-3.5">
      <p className={cn(label, tone === "ink" && "text-brass")}>{eyebrow}</p>
      <h2 className={title}>{text}</h2>
      {intro && <p className={cn("text-[1.0625rem] leading-[1.6]", tone === "ink" ? "text-ink-muted" : "text-body")}>{intro}</p>}
    </div>
  );
}
