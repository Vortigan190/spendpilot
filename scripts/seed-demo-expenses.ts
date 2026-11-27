// Adds the demo expenses to an existing Acme Corp without re-seeding the rest.
// Run: npx tsx scripts/seed-demo-expenses.ts [--reset]   (without --reset, does nothing if Acme has expenses)
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { LOCAL_DATABASE_URL } from "../src/server/lib/env";
import { seedDemoExpenses } from "../prisma/demo-expenses";

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL ?? LOCAL_DATABASE_URL }),
});

async function main() {
  const org = await db.organization.findUnique({ where: { slug: "acme" }, select: { id: true } });
  if (!org) return console.log("No Acme Corp: run npm run db:seed instead.");
  if (process.argv.includes("--reset")) {
    // Demo only: start the expenses part over (suppliers, departments, budgets too).
    await db.budget.deleteMany({ where: { organizationId: org.id } });
    await db.quote.deleteMany({ where: { organizationId: org.id } });
    await db.contract.deleteMany({ where: { organizationId: org.id } });
    await db.alert.deleteMany({ where: { organizationId: org.id, type: { in: ["CONTRACT_NOTICE", "CONTRACT_ENDING"] } } });
    await db.alert.deleteMany({ where: { organizationId: org.id, type: { in: ["BUDGET_WARNING", "BUDGET_EXCEEDED"] } } });
    await db.expense.deleteMany({ where: { organizationId: org.id } });
    await db.expenseImport.deleteMany({ where: { organizationId: org.id } });
    await db.supplier.deleteMany({ where: { organizationId: org.id } });
    await db.department.deleteMany({ where: { organizationId: org.id } });
  } else if (await db.expense.count({ where: { organizationId: org.id } })) {
    return console.log("Acme already has expenses (use --reset to start them over).");
  }
  const n = await seedDemoExpenses(db, org.id, null);
  console.log(`Added ${n} demo expenses to Acme Corp.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
