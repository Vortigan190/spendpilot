import { getTranslations } from "next-intl/server";
import { Check, Minus } from "lucide-react";
import { SectionHeading } from "./sections";
import { wrap } from "./styles";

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

/** SpendPilot next to the spreadsheet and the bigger tools, row by row. */
export async function Comparison() {
  const t = await getTranslations("marketing");
  const cell = (value: Cell) => {
    if (value === true) return <Check className="mx-auto size-5" strokeWidth={3} aria-label={t("yes")} />;
    if (value === false) return <Minus className="mx-auto size-5 text-[#77706a]" aria-label={t("no")} />;
    return <span>{t(value)}</span>;
  };
  return (
    <section className="bg-paper text-ink">
      <div className={`${wrap} pb-20 md:pb-28`}>
        <SectionHeading eyebrow={t("compareEyebrow")} title={t("compareTitle")} />
        <div className="mt-10 overflow-x-auto rounded-[1.375rem] border-[3px] border-ink bg-white shadow-[8px_8px_0_#14091f]">
          <table className="w-full min-w-[640px] text-[0.9375rem]">
            <thead>
              <tr className="bg-ink text-white">
                <th className="p-4 text-left">
                  <span className="sr-only">{t("feature")}</span>
                </th>
                {COLUMNS.map((c, i) => (
                  <th key={c} scope="col" className={`eyebrow p-4 text-center ${i === 0 ? "text-sun" : ""}`}>
                    {c.startsWith("col") ? t(c) : c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.label} className="border-t-2 border-ink">
                  <th scope="row" className="p-4 text-left font-semibold">
                    {t(r.label)}
                  </th>
                  {r.cells.map((value, i) => (
                    <td key={i} className={i === 0 ? "num bg-sun p-4 text-center font-semibold" : "num p-4 text-center text-[#4a4350]"}>
                      {cell(value)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
