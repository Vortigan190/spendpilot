import { createCallerFactory, router } from "./trpc";
import { alertRouter } from "./routers/alert";
import { apiKeyRouter } from "./routers/api-key";
import { assistantRouter } from "./routers/assistant";
import { auditRouter } from "./routers/audit";
import { billingRouter } from "./routers/billing";
import { budgetRouter } from "./routers/budget";
import { contractRouter } from "./routers/contract";
import { departmentRouter } from "./routers/department";
import { expenseRouter } from "./routers/expense";
import { expenseImportRouter } from "./routers/expense-import";
import { forecastRouter } from "./routers/forecast";
import { invoiceRouter } from "./routers/invoice";
import { organizationRouter } from "./routers/organization";
import { quoteRouter } from "./routers/quote";
import { reportRouter } from "./routers/report";
import { scannerRouter } from "./routers/scanner";
import { slackRouter } from "./routers/slack";
import { statementRouter } from "./routers/statement";
import { subscriptionRouter } from "./routers/subscription";
import { supplierRouter } from "./routers/supplier";
import { teamRouter } from "./routers/team";

export const appRouter = router({
  alert: alertRouter,
  apiKey: apiKeyRouter,
  assistant: assistantRouter,
  audit: auditRouter,
  billing: billingRouter,
  budget: budgetRouter,
  contract: contractRouter,
  department: departmentRouter,
  expense: expenseRouter,
  expenseImport: expenseImportRouter,
  forecast: forecastRouter,
  invoice: invoiceRouter,
  organization: organizationRouter,
  quote: quoteRouter,
  report: reportRouter,
  scanner: scannerRouter,
  slack: slackRouter,
  statement: statementRouter,
  subscription: subscriptionRouter,
  supplier: supplierRouter,
  team: teamRouter,
});

export type AppRouter = typeof appRouter;

export const createCaller = createCallerFactory(appRouter);
