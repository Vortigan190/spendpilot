// Hero signature: a printed receipt of one team's SaaS stack. Lines feed out
// one after another (pure CSS, see .receipt-line in globals.css) and the total
// lands last. Amounts are a sample and add up exactly.
import { getTranslations } from "next-intl/server";
import { getFormat } from "@/i18n/server";

interface Line {
  name: string;
  amount: number;
  flag?: { text: string; tone: "red" | "amber" | "indigo" };
}

const LINES: Line[] = [
  { name: "Google Workspace", amount: 168 },
  { name: "HubSpot", amount: 450 },
  { name: "AWS", amount: 340 },
  { name: "GitHub", amount: 252 },
  { name: "Datadog", amount: 186 },
  { name: "Slack", amount: 125 },
  { name: "Microsoft Teams", amount: 60, flag: { text: "flagSameSlack", tone: "red" } },
  { name: "Notion", amount: 80 },
  { name: "Confluence", amount: 57.5, flag: { text: "flagSameNotion", tone: "red" } },
  { name: "Adobe Creative Cloud", amount: 89.99 },
  { name: "LastPass", amount: 4, flag: { text: "flagNoOwner", tone: "amber" } },
  { name: "ChatGPT Team", amount: 60, flag: { text: "flagTrial", tone: "indigo" } },
];
const MORE = { count: 21, amount: 2974.51 };
const TOTAL = LINES.reduce((s, l) => s + l.amount, 0) + MORE.amount; // 4,847.00

const FLAG_TONE = {
  red: "text-[#dc2626]",
  amber: "text-[#b45309]",
  indigo: "text-[#4f46e5]",
};

export async function Receipt() {
  const [t, f] = await Promise.all([getTranslations("marketing"), getFormat()]);
  // Line amounts without the symbol, as on a till receipt; totals in euro.
  const amount = (n: number) => f.decimal(n, 2);
  const euro = (n: number) => f.money(n, "EUR", { cents: true });
  let step = 0;
  const delay = () => ({ animationDelay: `${0.35 + step++ * 0.11}s` });

  return (
    <figure className="relative mx-auto w-full max-w-[22rem]" aria-label={t("receiptLabel", { total: euro(TOTAL) })}>
      <div className="receipt-paper relative -rotate-[1.5deg] bg-white px-6 pt-6 pb-10 text-[#111827] shadow-[0_24px_48px_-16px_rgb(17_24_39/0.28),0_2px_6px_rgb(17_24_39/0.08)]">
        <header className="num text-center text-[11px] tracking-[0.18em] text-[#6b7280] uppercase">
          <p className="text-[13px] font-semibold tracking-[0.24em] text-[#111827]">{t("receiptTitle")}</p>
          <p className="mt-1">{t("receiptCompany")}</p>
          <p>{t("receiptSample")}</p>
        </header>

        <div className="my-4 border-t border-dashed border-[#d1d5db]" />

        <ul className="num space-y-1.5 text-[12.5px] leading-snug">
          {LINES.map((l) => (
            <li key={l.name} className="receipt-line" style={delay()}>
              <div className="flex gap-2">
                <span className="truncate">{l.name}</span>
                <span aria-hidden className="mb-1 min-w-4 flex-1 border-b border-dotted border-[#d1d5db]" />
                <span className="tabular-nums">{amount(l.amount)}</span>
              </div>
              {l.flag && (
                <p className={`pl-3 text-[11px] ${FLAG_TONE[l.flag.tone]}`}>
                  <span aria-hidden>↳ </span>
                  {t(l.flag.text)}
                </p>
              )}
            </li>
          ))}
          <li className="receipt-line text-[#6b7280]" style={delay()}>
            <div className="flex gap-2">
              <span>{t("receiptMore", { count: MORE.count })}</span>
              <span aria-hidden className="mb-1 flex-1 border-b border-dotted border-[#d1d5db]" />
              <span>{amount(MORE.amount)}</span>
            </div>
          </li>
        </ul>

        <div className="receipt-line my-4 border-t-2 border-[#111827]" style={delay()} />

        <div className="receipt-line receipt-total" style={delay()}>
          <div className="num flex items-baseline justify-between text-[11px] tracking-[0.18em] uppercase">
            <span>{t("receiptTotal")}</span>
            <span className="text-[#6b7280]">{t("receiptSubs")}</span>
          </div>
          <p className="num mt-1 text-right text-[2.6rem] leading-none font-semibold tracking-tight text-[#4f46e5]">
            {euro(TOTAL)}
          </p>
          <p className="num mt-2 text-right text-[11px] text-[#6b7280]">{t("receiptYear", { amount: euro(TOTAL * 12) })}</p>
        </div>
      </div>
    </figure>
  );
}
