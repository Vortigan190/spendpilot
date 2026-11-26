import { createCallerFactory, router } from "./trpc";
import { alertRouter } from "./routers/alert";
import { billingRouter } from "./routers/billing";
import { expenseRouter } from "./routers/expense";
import { invoiceRouter } from "./routers/invoice";
import { organizationRouter } from "./routers/organization";
import { scannerRouter } from "./routers/scanner";
import { statementRouter } from "./routers/statement";
import { subscriptionRouter } from "./routers/subscription";
import { teamRouter } from "./routers/team";

export const appRouter = router({
  alert: alertRouter,
  billing: billingRouter,
  expense: expenseRouter,
  invoice: invoiceRouter,
  organization: organizationRouter,
  scanner: scannerRouter,
  statement: statementRouter,
  subscription: subscriptionRouter,
  team: teamRouter,
});

export type AppRouter = typeof appRouter;

export const createCaller = createCallerFactory(appRouter);
