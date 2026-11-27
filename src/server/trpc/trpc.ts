import "server-only";
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { ZodError } from "zod";
import { getCurrentMember } from "@/server/auth/session";
import { canEdit, canManageMembers, canManageSpend } from "@/server/auth/permissions";
import { db } from "@/server/lib/db";
import { currentLocale } from "@/i18n/server";
import { msgIn } from "@/server/lib/server-messages";

export async function createContext() {
  const [member, locale] = await Promise.all([getCurrentMember(), currentLocale()]);
  return { db, member, locale };
}
export type Context = Awaited<ReturnType<typeof createContext>>;

const t = initTRPC.context<Context>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      data: {
        ...shape.data,
        zodError: error.cause instanceof ZodError ? error.cause.flatten() : null,
      },
    };
  },
});

export const router = t.router;
export const createCallerFactory = t.createCallerFactory;
export const publicProcedure = t.procedure;

export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.member) throw new TRPCError({ code: "UNAUTHORIZED" });
  return next({
    ctx: { ...ctx, member: ctx.member, orgId: ctx.member.organizationId },
  });
});

export const editorProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!canEdit(ctx.member.role)) {
    throw new TRPCError({ code: "FORBIDDEN", message: msgIn(ctx.locale, "viewersNoChanges") });
  }
  return next();
});

/** Managers and up: every expense, suppliers, budgets. */
export const managerProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!canManageSpend(ctx.member.role)) {
    throw new TRPCError({ code: "FORBIDDEN", message: msgIn(ctx.locale, "managersOnly") });
  }
  return next();
});

export const adminProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!canManageMembers(ctx.member.role)) {
    throw new TRPCError({ code: "FORBIDDEN", message: msgIn(ctx.locale, "adminsOnly") });
  }
  return next();
});
