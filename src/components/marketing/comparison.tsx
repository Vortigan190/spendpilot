import { getTranslations } from "next-intl/server";
import { SectionHeading } from "./sections";
import { td, th, wrap } from "./styles";
import { cn } from "@/lib/utils";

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

/** SpendPilot next to the spreadsheet and the bigger tools, row by row, in words. */
export async function Comparison() {
  const t = await getTranslations("marketing");
  const cell = (value: Cell) => (value === true ? t("yes") : value === false ? t("no") : t(value));
  return (
    <section className="bg-card">
      <div className={cn(wrap, "flex flex-col gap-9 pt-20 md:pt-24")}>
        <SectionHeading eyebrow={t("compareEyebrow")} title={t("compareTitle")} />
        <div className="overflow-x-auto border-t-2 border-rule">
          <table className="w-full min-w-[40rem] border-collapse">
            <thead>
              <tr>
                <th className={cn(th, "w-[32%]")}>
                  <span className="sr-only">{t("feature")}</span>
                </th>
                {COLUMNS.map((c, i) => (
                  <th key={c} scope="col" className={cn(th, i === 0 && "bg-paper text-foreground")}>
                    {c.startsWith("col") ? t(c) : c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.label}>
                  <th scope="row" className={cn(td, "font-normal")}>
                    {t(r.label)}
                  </th>
                  {r.cells.map((value, i) => (
                    <td key={i} className={cn(td, i === 0 ? "bg-paper font-medium" : "text-body", value === false && "text-muted-foreground")}>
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
