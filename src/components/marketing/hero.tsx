import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getFormat } from "@/i18n/server";
import { PLANS } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { SAMPLE_COUNT, SAMPLE_MONTHLY } from "./sample";
import { btn, btnPlain, btnSolid, label, td, th, wrap } from "./styles";

/** The four named lines of the sample statement; `cat` is a message key, `soon` marks a renewal within the week. */
const LINES = [
  { name: "AWS", cat: "catCloud", days: 4, eur: 340, soon: true },
  { name: "Datadog", cat: "catDev", days: 7, eur: 186, soon: false },
  { name: "Adobe Creative Cloud", cat: "catDesign", days: 61, eur: 89.99, soon: false },
  { name: "ChatGPT", cat: "catTrial", days: 2, eur: 60, soon: true },
] as const;
const NAMED = LINES.reduce((sum, l) => sum + l.eur, 0);

/** The opening: what the product is, next to a sample statement that adds up. */
export async function Hero() {
  const [t, f] = await Promise.all([getTranslations("prospetto"), getFormat()]);
  const from = f.money(Math.min(...PLANS.map((p) => p.monthly)), "EUR");
  const euro = (n: number) => f.money(n, "EUR", { cents: true });
  return (
    <section className="dots border-b-[1.5px] border-rule bg-paper">
      <div className={cn(wrap, "flex flex-wrap items-center gap-x-14 gap-y-12 py-14 md:py-20")}>
        <div className="flex min-w-0 flex-[1_1_28.75rem] flex-col gap-6">
          <p className={label}>{t("heroLabel")}</p>
          <h1 className="text-[clamp(2.5rem,5.4vw,4.5rem)] font-semibold">
            {t.rich("heroTitleMix", { m: (c) => <span className="bg-sun box-decoration-clone px-1.5">{c}</span> })}
          </h1>
          <p className="max-w-[32.5rem] text-lg leading-[1.6] text-body md:text-[1.15625rem]">{t("heroBody")}</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/sign-up" className={cn(btn, btnSolid)}>
              {t("heroStart", { amount: from })}
            </Link>
            <Link href="#moduli" className={cn(btn, btnPlain)}>
              {t("heroModules")}
            </Link>
          </div>
        </div>

        <figure aria-label={t("tableLabel", { total: f.money(SAMPLE_MONTHLY, "EUR") })} className="pop min-w-0 flex-[1_1_30rem] overflow-hidden bg-card shadow-[6px_6px_0_#ff5a1f]">
          <figcaption className="flex flex-wrap items-baseline justify-between gap-3 border-b-2 border-rule px-5 py-4">
            <span className="display text-[1.3125rem]">{t("tableTitle")}</span>
            <span className={label}>{t("tableCompany")}</span>
          </figcaption>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse sm:min-w-[26rem]">
              <thead>
                <tr>
                  <th scope="col" className={th}>
                    {t("colItem")}
                  </th>
                  <th scope="col" className={cn(th, "max-[420px]:hidden")}>
                    {t("colRenewal")}
                  </th>
                  <th scope="col" className={cn(th, "text-right")}>
                    {t("colAmount")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {LINES.map((l) => (
                  <tr key={l.name}>
                    <td className={td}>
                      {l.name}
                      <span className="block text-[0.8125rem] text-muted-foreground">{t(l.cat)}</span>
                    </td>
                    <td className={cn(td, "num max-[420px]:hidden", l.soon && "text-danger")}>{t("days", { count: l.days })}</td>
                    <td className={cn(td, "num text-right whitespace-nowrap")}>{euro(l.eur)}</td>
                  </tr>
                ))}
                <tr>
                  <td className={td}>{t("others", { count: SAMPLE_COUNT - LINES.length })}</td>
                  <td className={cn(td, "num max-[420px]:hidden")}>—</td>
                  <td className={cn(td, "num text-right whitespace-nowrap")}>{euro(SAMPLE_MONTHLY - NAMED)}</td>
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" className="px-3 py-3.5 text-left text-[0.9375rem] font-semibold sm:px-4">
                    {t("total")}
                  </th>
                  <td className="max-[420px]:hidden" />
                  <td className="num px-3 py-3.5 text-right text-[1.0625rem] font-medium whitespace-nowrap sm:px-4 sm:text-[1.1875rem]">{euro(SAMPLE_MONTHLY)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </figure>
      </div>
    </section>
  );
}
