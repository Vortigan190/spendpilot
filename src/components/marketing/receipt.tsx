// The hero's signature: a till receipt of one company's subscriptions, tilted,
// with a rubber stamp on it. The lines are a sample; the total matches the
// example used further down the page.
import { getTranslations } from "next-intl/server";
import { getFormat } from "@/i18n/server";
import { SAMPLE_COUNT, SAMPLE_MONTHLY } from "./sample";

type Line = { name: string; amount: number; gone?: boolean } | { flag: "receiptRenews" | "receiptNoOwner"; tone: string };

const LINES: Line[] = [
  { name: "AWS", amount: 340 },
  { name: "Datadog", amount: 186 },
  { name: "Adobe Creative Cloud", amount: 89.99 },
  { name: "Asana", amount: 65.97, gone: true },
  { name: "ChatGPT", amount: 60 },
  { flag: "receiptRenews", tone: "bg-sun" },
  { name: "Confluence", amount: 57.5 },
  { name: "Buffer", amount: 18 },
  { flag: "receiptNoOwner", tone: "bg-rose" },
  { name: "Calendly", amount: 16 },
];
const NAMED = LINES.filter((l) => "name" in l).length;

export async function Receipt() {
  const [t, f] = await Promise.all([getTranslations("landing"), getFormat()]);
  const total = f.money(SAMPLE_MONTHLY, "EUR");
  return (
    <figure
      aria-label={t("receiptLabel", { total })}
      className="anim-tilt num relative w-[22.5rem] max-w-full border-[3px] border-ink bg-white px-6 pt-7 pb-24 text-sm leading-[1.9] text-ink uppercase shadow-[14px_14px_0_#14091f]"
    >
      <p className="text-center text-[1.0625rem] font-semibold">*** SpendPilot ***</p>
      <p className="text-center">{t("receiptCompany")}</p>
      <div className="my-3 border-t-2 border-dashed border-ink" />
      <ul>
        {LINES.map((l) =>
          "flag" in l ? (
            <li key={l.flag} className={`px-1.5 font-semibold ${l.tone}`}>
              &gt; {t(l.flag)}
            </li>
          ) : (
            <li key={l.name} className={`flex justify-between gap-3 ${l.gone ? "text-[#6b6470] line-through" : ""}`}>
              <span className="min-w-0 truncate">
                {l.name}
                {l.gone && ` (${t("receiptCancelled")})`}
              </span>
              <span>{f.decimal(l.amount, 2)}</span>
            </li>
          ),
        )}
        <li>{t("receiptMore", { count: SAMPLE_COUNT - NAMED })}</li>
      </ul>
      <div className="my-3 border-t-2 border-dashed border-ink" />
      <p className="flex justify-between gap-3 text-[1.1875rem] font-semibold">
        <span>{t("receiptTotal")}</span>
        <span>{total}</span>
      </p>
      <p
        aria-hidden
        className="absolute right-4 bottom-5 -rotate-[8deg] border-4 border-[#d92c1f] px-3 py-0.5 text-xl font-semibold tracking-[0.06em] text-[#d92c1f]"
      >
        {t("receiptStamp")}
      </p>
    </figure>
  );
}
