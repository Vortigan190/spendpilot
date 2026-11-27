import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, Check, Minus, Plus } from "lucide-react";
import { SectionHeading } from "./sections";

/** true / false, or the message key of a short text cell. */
type Cell = true | false | string;

const COLUMNS = ["SpendPilot", "colSheet", "Ramp / Brex", "Zylo / Vertice"];
const ROWS: { label: string; cells: Cell[] }[] = [
  { label: "rowPrice", cells: ["cPriceUs", "cFree", "cPerUser", "cEnterprise"] },
  { label: "rowSetup", cells: ["c2min", "cHours", "cDays", "cWeeks"] },
  { label: "rowFinds", cells: [true, false, "cCardOnly", true] },
  { label: "rowOwners", cells: [true, "cManual", true, true] },
  { label: "rowCard", cells: [true, true, false, true] },
  { label: "rowHealth", cells: [true, false, false, true] },
  { label: "rowCancel", cells: [true, false, false, false] },
  { label: "rowFit", cells: [true, "cBarely", "cOverkill", "cWayOverkill"] },
];

export async function Comparison() {
  const t = await getTranslations("marketing");
  const cell = (value: Cell) => {
    if (value === true) return <Check className="mx-auto size-4 text-primary" aria-label={t("yes")} />;
    if (value === false) return <Minus className="mx-auto size-4 text-muted-foreground/60" aria-label={t("no")} />;
    return <span>{t(value)}</span>;
  };
  return (
    <section className="mx-auto max-w-6xl px-4 py-20 md:px-8 md:py-24">
      <SectionHeading eyebrow={t("compareEyebrow")} title={t("compareTitle")} />
      <div className="panel mt-10 overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="p-4 text-left font-medium text-muted-foreground">
                <span className="sr-only">{t("feature")}</span>
              </th>
              {COLUMNS.map((c, i) => (
                <th
                  key={c}
                  scope="col"
                  className={
                    i === 0
                      ? "eyebrow bg-ink p-4 text-center text-[10.5px] text-ink-foreground"
                      : "eyebrow p-4 text-center text-[10.5px] text-muted-foreground"
                  }
                >
                  {c.startsWith("col") ? t(c) : c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {ROWS.map((r) => (
              <tr key={r.label}>
                <th scope="row" className="p-4 text-left font-normal text-muted-foreground">
                  {t(r.label)}
                </th>
                {r.cells.map((value, i) => (
                  <td key={i} className={i === 0 ? "bg-accent/60 p-4 text-center font-medium text-accent-foreground" : "p-4 text-center"}>
                    {cell(value)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const FAQ = [1, 2, 3, 4, 5, 6] as const;

export async function Faq() {
  const t = await getTranslations("marketing");
  return (
    <section id="faq" className="scroll-mt-20 border-t bg-card">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 md:px-8 md:py-24 lg:grid-cols-[1fr_1.6fr]">
        <SectionHeading eyebrow={t("faq")} title={t("faqTitle")} />
        <div className="divide-y border-y">
          {FAQ.map((n) => (
            <details key={n} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded font-medium outline-none focus-visible:text-primary [&::-webkit-details-marker]:hidden">
                {t(`q${n}`)}
                <Plus aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-45" />
              </summary>
              <p className="mt-3 max-w-2xl text-pretty text-muted-foreground">{t(`a${n}`)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export async function FinalCta() {
  const t = await getTranslations("marketing");
  return (
    <section className="bg-card">
      <div className="mx-auto max-w-6xl px-4 pb-20 md:px-8 md:pb-24">
        <div className="relative overflow-hidden rounded-2xl bg-ink px-6 py-16 text-ink-foreground shadow-raised sm:px-12 sm:py-20">
          <div aria-hidden className="guilloche-rosette pointer-events-none absolute -top-40 -right-32 size-[36rem] text-brass/25" />
          <div aria-hidden className="guilloche-rosette pointer-events-none absolute -bottom-52 -left-40 size-[30rem] text-brass/15" />
          <div className="relative max-w-2xl">
            <h2 className="font-display text-4xl leading-[1.05] font-medium tracking-[-0.02em] text-balance sm:text-6xl">{t("ctaTitle")}</h2>
            <p className="mt-5 text-lg text-ink-muted">{t("ctaBody")}</p>
            <Link
              href="/sign-up"
              className="mt-9 inline-flex h-11 items-center gap-1.5 rounded-lg bg-white px-5 text-base font-medium text-[#0f1a2e] outline-none transition-colors hover:bg-white/90 focus-visible:ring-3 focus-visible:ring-white/50 [&_svg]:size-4"
            >
              {t("getStarted")} <ArrowRight />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
