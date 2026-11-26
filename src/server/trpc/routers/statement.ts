import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { hasFeature } from "@/lib/plans";
import { claudeConfigured } from "@/server/lib/env";
import { importStatementCandidates } from "@/server/statements/import";
import { editorProcedure, protectedProcedure, router } from "../trpc";
import { BILLING_CYCLES } from "@/types";
import { serverMsg } from "@/server/lib/server-messages";

const candidate = z.object({
  name: z.string().trim().min(1).max(80),
  statementText: z.string().trim().max(200).default(""),
  amount: z.number().positive().max(1_000_000),
  currency: z.string().regex(/^[A-Z]{3}$/),
  billingCycle: z.enum(BILLING_CYCLES),
  nextRenewal: z.coerce.date().nullable().default(null),
  lastCharge: z.coerce.date().nullable().default(null),
  confidence: z.number().min(0).max(1),
});

export const statementRouter = router({
  status: protectedProcedure.query(({ ctx }) => ({
    canImport: hasFeature(ctx.member.organization.plan, "bankStatements"),
    /** PDF statements need the AI reader; CSV works without it. */
    pdf: claudeConfigured(),
  })),

  /** Imports the candidates a person picked from the upload's results. */
  importFound: editorProcedure
    .input(z.object({ candidates: z.array(candidate).min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      if (!hasFeature(ctx.member.organization.plan, "bankStatements")) {
        throw new TRPCError({ code: "FORBIDDEN", message: await serverMsg("statementsPro") });
      }
      return importStatementCandidates(ctx.orgId, ctx.member.id, input.candidates);
    }),
});
