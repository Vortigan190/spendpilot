import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getFormat } from "@/i18n/server";
import { PLANS } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { Receipt } from "./receipt";
import { SiteHeader } from "./site-header";
import { bigButton, chip, inkButton, whiteButton, wrap } from "./styles";

export async function Hero() {
  const [t, f] = await Promise.all([getTranslations("landing"), getFormat()]);
  const from = f.money(Math.min(...PLANS.map((p) => p.monthly)), "EUR");
  const facts = [
    { dot: "bg-[#18b26b]", text: t("chipBank") },
    { dot: "bg-violet", text: t("chipAlerts") },
    { dot: "bg-orange", text: t("chipPrice", { amount: from }) },
  ];
  return (
    <div className="bg-hero relative overflow-hidden text-ink">
      <div aria-hidden className="dots pointer-events-none absolute inset-0" />
      <SiteHeader overlay />
      <section className={cn(wrap, "relative flex flex-wrap items-start gap-x-12 gap-y-10 pt-6 md:pt-9")}>
        <div className="flex min-w-0 flex-[999_1_35rem] flex-col gap-7 lg:pb-24">
          <p>
            <span className={chip}>
              <span aria-hidden className="size-2.5 rounded-full bg-pink" />
              {t("heroChip")}
            </span>
          </p>
          <h1 className="text-[clamp(3.25rem,11.5vw,11.25rem)] leading-[0.88]">
            {t.rich("heroTitle", { w: (c) => <span className="text-white [text-shadow:0.03em_0.03em_0_#14091f]">{c}</span> })}
          </h1>
          <p className="max-w-[35rem] text-lg leading-normal font-medium text-pretty md:text-[1.3125rem]">{t("heroBody")}</p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/sign-up" className={cn(bigButton, inkButton)}>
              {t("startNow")}
            </Link>
            <Link href="#demo" className={cn(bigButton, whiteButton)}>
              {t("heroCut")}
            </Link>
          </div>
          <ul className="flex flex-wrap gap-2.5">
            {facts.map((c) => (
              <li key={c.text} className={cn(chip, "text-sm")}>
                <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", c.dot)} />
                {c.text}
              </li>
            ))}
          </ul>
        </div>
        <div className="relative -mb-[4.5rem] flex min-w-0 flex-[1_1_22.5rem] justify-center">
          <Receipt />
          <p
            aria-hidden
            className="anim-bob absolute top-28 right-[calc(100%-1rem)] hidden rounded-[1.125rem] border-[3px] border-ink bg-sun px-4 py-3 text-[0.9375rem] font-semibold whitespace-nowrap shadow-[5px_5px_0_#14091f] xl:block"
          >
            {t("tagBudget")}
          </p>
          <p
            aria-hidden
            className="anim-bob-slow absolute -top-7 -right-5 hidden rounded-[1.125rem] border-[3px] border-ink bg-violet px-4 py-3 text-[0.9375rem] font-semibold whitespace-nowrap text-white shadow-[5px_5px_0_#14091f] xl:block"
          >
            {t("tagDuplicates")}
          </p>
        </div>
      </section>
    </div>
  );
}

const NAMES = ["AWS", "Adobe", "Datadog", "ChatGPT", "Asana", "Confluence", "Buffer", "Calendly", "Canva"];

/** The ink band of tool names running under the hero. */
export async function Marquee() {
  const t = await getTranslations("landing");
  const run = (
    <span className="pr-10">
      {NAMES.map((n, i) => (
        <span key={n}>
          {n} <span className={i % 2 ? "text-pink" : "text-orange"}>→</span>{" "}
        </span>
      ))}
      <span className="text-white">{t("marquee")}</span> <span className="text-pink">→</span>
    </span>
  );
  return (
    <div aria-hidden className="overflow-hidden bg-ink py-4 text-sun">
      <div className="marquee-track display text-[2rem] md:text-[2.75rem]">
        {run}
        {run}
      </div>
    </div>
  );
}
