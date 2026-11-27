// Runs every assistant tool on the demo workspace (Acme Corp) the way the
// model would call it, without calling the model. For checking what the
// assistant can see. "server-only" must resolve to an empty module outside Next:
// node --require <hook that maps server-only to an empty file> --import tsx scripts/try-assistant-tools.mts
import { buildTools } from "../src/server/assistant/agent";
import { db } from "../src/server/lib/db";

const org = await db.organization.findUnique({ where: { slug: "acme" }, select: { id: true } });
if (!org) throw new Error("No Acme Corp: run npm run db:seed first.");

const now = new Date();
const month = now.toISOString().slice(0, 7);
const tools = buildTools(org.id, now, () => {});
const calls: Record<string, unknown> = {
  get_spending_summary: { start_date: `${month}-01`, end_date: `${month}-31` },
  get_spending_breakdown: { start_date: `${now.getFullYear()}-01-01`, end_date: `${now.getFullYear()}-12-31`, group_by: "department" },
  compare_periods: {
    period1_start: "2026-10-01",
    period1_end: "2026-10-31",
    period2_start: "2026-11-01",
    period2_end: "2026-11-30",
    group_by: "category",
  },
  search_expenses: { supplier: "enel energia spa", limit: 5 },
  get_supplier_spending: { start_date: "2026-01-01", end_date: "2026-12-31", limit: 3 },
  get_subscriptions: {},
  get_upcoming_payments: { days: 30 },
  find_unusual_expenses: { lookback_days: 90 },
  get_budget_status: {},
};

for (const tool of tools) {
  const input = calls[tool.name];
  // The same validation the tool runner applies to the model's input.
  const parsed = tool.parse(input);
  const out = String(await tool.run(parsed as never));
  console.log(`\n=== ${tool.name} (${out.length} chars)\n${out.slice(0, 700)}${out.length > 700 ? " …" : ""}`);
}
// A name that doesn't exist: the tool says what does.
const search = tools.find((t) => t.name === "search_expenses")!;
console.log("\n=== unknown department\n" + String(await search.run(search.parse({ department: "Logistica" }) as never)));
await db.$disconnect();
