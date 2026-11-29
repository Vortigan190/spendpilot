import Anthropic from "@anthropic-ai/sdk";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { PLAN_LIMITS } from "@/lib/plans";
import { askAssistant, type AssistantResult } from "@/server/assistant/agent";
import { claudeConfigured, env } from "@/server/lib/env";
import { msgIn } from "@/server/lib/server-messages";
import { protectedProcedure, router, type Context } from "../trpc";

type Ctx = Context & { orgId: string; member: NonNullable<Context["member"]> };

const startOfMonth = () => new Date(new Date().getFullYear(), new Date().getMonth(), 1);

/** Questions this month that got an answer (or a refusal): failed calls don't count. */
const usedThisMonth = (ctx: Ctx) =>
  ctx.db.aiUsage.count({
    where: { organizationId: ctx.orgId, createdAt: { gte: startOfMonth() }, outcome: { not: "error" } },
  });

const limitFor = (ctx: Ctx) => PLAN_LIMITS[ctx.member.organization.plan].aiQuestionsPerMonth;

const turn = z.object({ role: z.enum(["user", "assistant"]), text: z.string().trim().min(1).max(8000) });

/** A plain message for each kind of API failure; typed errors, most specific first. */
function failureKey(err: unknown): string {
  // Anthropic answers 400 when the account has run out of credit.
  if (err instanceof Anthropic.BadRequestError && err.message.includes("credit balance")) return "assistantCredit";
  if (err instanceof Anthropic.RateLimitError) return "assistantBusy";
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) return "assistantKey";
  if (err instanceof Anthropic.APIConnectionError) return "assistantOffline";
  if (err instanceof Anthropic.InternalServerError) return "assistantBusy";
  return "assistantFailed";
}

export const assistantRouter = router({
  status: protectedProcedure.query(async ({ ctx }) => {
    const limit = limitFor(ctx);
    return {
      configured: claudeConfigured(),
      used: await usedThisMonth(ctx),
      limit: Number.isFinite(limit) ? limit : null,
    };
  }),

  /**
   * Everyone in the workspace can ask. The assistant reads; for people who can
   * edit it can also prepare changes, which happen only when they confirm.
   */
  ask: protectedProcedure
    .input(
      z.object({
        question: z.string().trim().min(1).max(2000),
        // Earlier turns of this conversation, oldest first (kept by the page, not stored).
        history: z.array(turn).max(20),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (!claudeConfigured()) {
        throw new TRPCError({ code: "PRECONDITION_FAILED", message: msgIn(ctx.locale, "assistantOff") });
      }
      const limit = limitFor(ctx);
      const used = await usedThisMonth(ctx);
      if (used >= limit) {
        throw new TRPCError({ code: "FORBIDDEN", message: msgIn(ctx.locale, "assistantLimit", { limit }) });
      }
      // The conversation must alternate, starting with a question and ending with an answer.
      if (input.history.some((t, i) => t.role !== (i % 2 === 0 ? "user" : "assistant")) || input.history.length % 2 === 1) {
        throw new TRPCError({ code: "BAD_REQUEST", message: msgIn(ctx.locale, "assistantBadHistory") });
      }

      let result: AssistantResult;
      try {
        result = await askAssistant({
          orgId: ctx.orgId,
          locale: ctx.locale,
          currency: ctx.member.organization.currency,
          history: input.history,
          question: input.question,
          role: ctx.member.role,
          plan: ctx.member.organization.plan,
        });
      } catch (err) {
        await ctx.db.aiUsage.create({
          data: {
            organizationId: ctx.orgId,
            memberId: ctx.member.id,
            model: env.ASSISTANT_MODEL,
            inputTokens: 0,
            outputTokens: 0,
            outcome: "error",
          },
        });
        console.error("assistant failed", err);
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: msgIn(ctx.locale, failureKey(err)) });
      }

      await ctx.db.aiUsage.create({
        data: {
          organizationId: ctx.orgId,
          memberId: ctx.member.id,
          model: result.model,
          inputTokens: result.usage.input,
          outputTokens: result.usage.output,
          cacheReadTokens: result.usage.cacheRead,
          cacheWriteTokens: result.usage.cacheWrite,
          toolCalls: result.toolsUsed.length,
          outcome: result.outcome,
        },
      });
      return {
        answer: result.answer,
        outcome: result.outcome,
        toolsUsed: result.toolsUsed,
        proposals: result.proposals,
        used: result.outcome === "error" ? used : used + 1,
        limit: Number.isFinite(limit) ? limit : null,
      };
    }),
});
