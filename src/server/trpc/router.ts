import { createCallerFactory, router } from "./trpc";
import { alertRouter } from "./routers/alert";
import { billingRouter } from "./routers/billing";
import { organizationRouter } from "./routers/organization";
import { scannerRouter } from "./routers/scanner";
import { subscriptionRouter } from "./routers/subscription";
import { teamRouter } from "./routers/team";

export const appRouter = router({
  alert: alertRouter,
  billing: billingRouter,
  organization: organizationRouter,
  scanner: scannerRouter,
  subscription: subscriptionRouter,
  team: teamRouter,
});

export type AppRouter = typeof appRouter;

export const createCaller = createCallerFactory(appRouter);
