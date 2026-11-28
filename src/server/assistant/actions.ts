import "server-only";
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { MAX_PROPOSAL_ITEMS, MAX_PROPOSALS, type AssistantProposal } from "@/lib/assistant-actions";
import { hasFeature } from "@/lib/plans";
import { canEdit } from "@/server/auth/permissions";
import { EXPENSE_CATEGORIES } from "@/server/expenses/rules";
import { db } from "@/server/lib/db";
import type { Plan, Role } from "@/types";

// The assistant's "do" tools. None of them does anything: each one checks
// that the records belong to this workspace and hands back a proposal for the
// person to confirm. The confirmation goes through the app's own endpoints,
// which check the person's role again.

const ids = z.array(z.string().max(40)).min(1).max(MAX_PROPOSAL_ITEMS).describe("The `id` values of the records, exactly as the read tools returned them");
const ymd = (d: Date) => d.toISOString().slice(0, 10);

const PROPOSED = "Proposal shown to the person with a Confirm button. Nothing has changed yet: say it is ready to confirm, never that it was done.";
const fail = (error: string) => JSON.stringify({ error });

export function buildActionTools(opts: { orgId: string; role: Role; plan: Plan; onUse: (name: string) => void; propose: (p: AssistantProposal) => boolean }) {
  // People who can only view get no action tools at all.
  if (!canEdit(opts.role)) return [];
  const { orgId } = opts;

  const tool = <S extends z.ZodType>(name: string, description: string, inputSchema: S, run: (input: z.infer<S>) => Promise<AssistantProposal | string>) =>
    betaZodTool({
      name,
      description,
      inputSchema,
      run: async (input) => {
        opts.onUse(name);
        try {
          const result = await run(input);
          if (typeof result === "string") return fail(result);
          return opts.propose(result) ? JSON.stringify({ ok: true, note: PROPOSED }) : fail(`At most ${MAX_PROPOSALS} proposals per answer.`);
        } catch {
          return fail("The proposal couldn't be prepared just now.");
        }
      },
    });

  const activeSubs = (wanted: string[]) =>
    db.saasSubscription.findMany({ where: { organizationId: orgId, archivedAt: null, id: { in: wanted } }, select: { id: true, name: true }, orderBy: { name: "asc" } });

  return [
    tool(
      "propose_mark_subscriptions_reviewed",
      "Prepares marking subscriptions as reviewed (someone checked them before their renewal and decided to keep them). Use ids from get_subscriptions or get_upcoming_payments. The person confirms with a button.",
      z.object({ subscription_ids: ids }),
      async (i) => {
        const found = await activeSubs(i.subscription_ids);
        if (!found.length) return "None of these ids is a subscription in this workspace. Read the subscriptions again and use their ids.";
        return { kind: "markReviewed", ids: found.map((s) => s.id), names: found.map((s) => s.name) };
      },
    ),
    ...(hasFeature(opts.plan, "teamOwnership")
      ? [
          tool(
            "propose_assign_owner",
            "Prepares making one person the owner of subscriptions (the one who answers for them at renewal). Give the person's name or email as it appears in the team. The person confirms with a button.",
            z.object({ subscription_ids: ids, owner: z.string().min(1).max(120).describe("The new owner's name or email") }),
            async (i) => {
              const wanted = i.owner.trim().toLowerCase();
              const members = await db.member.findMany({ where: { organizationId: orgId }, select: { id: true, name: true, email: true } });
              const matches = members.filter((m) => m.email.toLowerCase() === wanted || (m.name ?? "").toLowerCase() === wanted);
              const loose = matches.length ? matches : members.filter((m) => (m.name ?? "").toLowerCase().includes(wanted));
              if (loose.length !== 1) {
                return loose.length
                  ? `More than one person matches: ${loose.map((m) => m.name ?? m.email).join(", ")}. Ask which one.`
                  : `Nobody in the team is called that. The team: ${members.map((m) => m.name ?? m.email).join(", ")}.`;
              }
              const found = await activeSubs(i.subscription_ids);
              if (!found.length) return "None of these ids is a subscription in this workspace. Read the subscriptions again and use their ids.";
              return { kind: "assignOwner", ids: found.map((s) => s.id), names: found.map((s) => s.name), ownerId: loose[0].id, ownerName: loose[0].name ?? loose[0].email };
            },
          ),
        ]
      : []),
    tool(
      "propose_mark_expenses_paid",
      "Prepares marking unpaid expenses as paid today. Use ids from search_expenses or get_upcoming_payments. The person confirms with a button.",
      z.object({ expense_ids: ids }),
      async (i) => {
        const found = await db.expense.findMany({
          where: { organizationId: orgId, deletedAt: null, id: { in: i.expense_ids }, status: { in: ["PLANNED", "INVOICED", "PARTIALLY_PAID"] } },
          select: { id: true, description: true, amount: true, currency: true, expenseDate: true },
          orderBy: { expenseDate: "asc" },
        });
        if (!found.length) return "None of these ids is an unpaid expense in this workspace. Search the expenses again and use their ids.";
        return { kind: "markPaid", items: found.map((e) => ({ id: e.id, description: e.description, amount: Number(e.amount), currency: e.currency, date: ymd(e.expenseDate) })) };
      },
    ),
    tool(
      "propose_add_expense",
      "Prepares a new expense from what the person said (what, how much, when, to whom). Ask for the amount if it wasn't given: never guess one. The person confirms with a button.",
      z.object({
        description: z.string().trim().min(1).max(200),
        amount: z.number().positive().max(100_000_000).describe("VAT included"),
        currency: z.string().regex(/^[A-Z]{3}$/).describe("ISO code; the workspace's main currency unless the person named another"),
        expense_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("YYYY-MM-DD; today unless the person gave a date"),
        supplier: z.string().trim().max(120).optional(),
        category: z.enum(EXPENSE_CATEGORIES).optional(),
        status: z.enum(["PLANNED", "INVOICED", "PAID"]).optional().describe("PAID unless the person said it is still to pay"),
      }),
      async (i) => ({
        kind: "addExpense",
        expense: {
          description: i.description,
          amount: Math.round(i.amount * 100) / 100,
          currency: i.currency,
          expenseDate: i.expense_date,
          supplierName: i.supplier || null,
          category: i.category ?? "OTHER",
          status: i.status ?? "PAID",
        },
      }),
    ),
  ];
}
