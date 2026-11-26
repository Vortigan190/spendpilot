import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, Check, Minus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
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
    <section className="mx-auto max-w-6xl px-4 py-24 md:px-8">
      <SectionHeading eyebrow={t("compareEyebrow")} title={t("compareTitle")} />
      <div className="mt-10 overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b">
              <th className="p-4 text-left font-medium text-muted-foreground">
                <span className="sr-only">{t("feature")}</span>
              </th>
              {COLUMNS.map((c, i) => (
                <th
                  key={c}
                  scope="col"
                  className={i === 0 ? "bg-accent p-4 text-center font-semibold text-accent-foreground" : "p-4 text-center font-medium"}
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
                  <td key={i} className={i === 0 ? "num bg-accent/50 p-4 text-center font-medium" : "num p-4 text-center"}>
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
    <section id="faq" className="scroll-mt-20 border-y bg-card">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-24 md:px-8 lg:grid-cols-[1fr_1.6fr]">
        <SectionHeading eyebrow={t("faq")} title={t("faqTitle")} />
        <div className="divide-y border-y">
          {FAQ.map((n) => (
            <details key={n} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium outline-none focus-visible:text-primary [&::-webkit-details-marker]:hidden">
                {t(`q${n}`)}
                <span aria-hidden className="num text-lg text-muted-foreground transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-3 text-muted-foreground">{t(`a${n}`)}</p>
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
    <section className="mx-auto max-w-6xl px-4 py-24 md:px-8">
      <div className="relative overflow-hidden rounded-3xl bg-foreground px-6 py-16 text-center text-background sm:px-12">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_90%_at_50%_120%,color-mix(in_oklab,var(--primary)_55%,transparent),transparent)]"
        />
        <h2 className="relative text-3xl font-semibold tracking-[-0.025em] text-balance sm:text-5xl">{t("ctaTitle")}</h2>
        <p className="relative mt-4 text-lg opacity-75">{t("ctaBody")}</p>
        <Link href="/sign-up" className={buttonVariants({ size: "lg", className: "relative mt-8 h-11 px-5 text-base" })}>
          {t("getStarted")} <ArrowRight />
        </Link>
      </div>
    </section>
  );
}
