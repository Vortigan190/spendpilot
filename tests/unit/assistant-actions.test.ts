import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AssistantProposal } from "@/lib/assistant-actions";

vi.mock("server-only", () => ({}));

// A tiny stand-in for the database: two subscriptions, one unpaid expense and two people in "org1".
const subs = [
  { id: "sub_a", name: "Figma", organizationId: "org1", archivedAt: null },
  { id: "sub_b", name: "Slack", organizationId: "org1", archivedAt: null },
  { id: "sub_other", name: "Their tool", organizationId: "org2", archivedAt: null },
];
const expenses = [
  { id: "exp_open", description: "Affitto", amount: 2400, currency: "EUR", expenseDate: new Date("2026-11-01"), status: "INVOICED", organizationId: "org1" },
  { id: "exp_paid", description: "Luce", amount: 200, currency: "EUR", expenseDate: new Date("2026-11-02"), status: "PAID", organizationId: "org1" },
  { id: "exp_other", description: "Not ours", amount: 1, currency: "EUR", expenseDate: new Date("2026-11-02"), status: "PLANNED", organizationId: "org2" },
];
const members = [
  { id: "m1", name: "Ana Rossi", email: "ana@acme.test", organizationId: "org1" },
  { id: "m2", name: "Ana Bianchi", email: "anab@acme.test", organizationId: "org1" },
  { id: "m3", name: "Luca Verdi", email: "luca@acme.test", organizationId: "org1" },
];

vi.mock("@/server/lib/db", () => ({
  db: {
    saasSubscription: {
      findMany: async ({ where }: { where: { organizationId: string; id: { in: string[] } } }) =>
        subs.filter((s) => s.organizationId === where.organizationId && where.id.in.includes(s.id)),
    },
    expense: {
      findMany: async ({ where }: { where: { organizationId: string; id: { in: string[] }; status: { in: string[] } } }) =>
        expenses.filter((e) => e.organizationId === where.organizationId && where.id.in.includes(e.id) && where.status.in.includes(e.status)),
    },
    member: { findMany: async ({ where }: { where: { organizationId: string } }) => members.filter((m) => m.organizationId === where.organizationId) },
  },
}));

const { buildActionTools } = await import("@/server/assistant/actions");

let proposals: AssistantProposal[];
const tools = (role: "OWNER" | "EDITOR" | "VIEWER" = "EDITOR", plan: "SOLO" | "STARTER" | "PRO" = "PRO", max = 4) =>
  buildActionTools({ orgId: "org1", role, plan, onUse: () => {}, propose: (p) => proposals.length < max && proposals.push(p) > 0 });
const run = async (list: ReturnType<typeof tools>, name: string, input: unknown) => {
  const tool = list.find((t) => t.name === name)!;
  return JSON.parse(String(await (tool.run as (i: unknown) => Promise<unknown>)(input)));
};

beforeEach(() => {
  proposals = [];
});

describe("what the assistant can prepare", () => {
  it("gives no action tools to people who can only view", () => {
    expect(tools("VIEWER")).toEqual([]);
    expect(tools("EDITOR").map((t) => t.name)).toContain("propose_mark_expenses_paid");
  });

  it("offers owners only on plans with team ownership", () => {
    expect(tools("OWNER", "SOLO").map((t) => t.name)).not.toContain("propose_assign_owner");
    expect(tools("OWNER", "STARTER").map((t) => t.name)).toContain("propose_assign_owner");
  });

  it("keeps only this workspace's subscriptions, and changes nothing", async () => {
    const out = await run(tools(), "propose_mark_subscriptions_reviewed", { subscription_ids: ["sub_b", "sub_other", "made_up", "sub_a"] });
    expect(out.ok).toBe(true);
    expect(out.note).toMatch(/Nothing has changed yet/);
    expect(proposals).toEqual([{ kind: "markReviewed", ids: ["sub_a", "sub_b"], names: ["Figma", "Slack"] }]);
  });

  it("refuses when none of the ids is ours", async () => {
    const out = await run(tools(), "propose_mark_subscriptions_reviewed", { subscription_ids: ["sub_other"] });
    expect(out.error).toMatch(/None of these ids/);
    expect(proposals).toEqual([]);
  });

  it("proposes paying only expenses that are ours and still unpaid", async () => {
    await run(tools(), "propose_mark_expenses_paid", { expense_ids: ["exp_open", "exp_paid", "exp_other"] });
    expect(proposals).toEqual([{ kind: "markPaid", items: [{ id: "exp_open", description: "Affitto", amount: 2400, currency: "EUR", date: "2026-11-01" }] }]);
  });

  it("asks which person when a name matches more than one, and finds an exact one", async () => {
    const vague = await run(tools(), "propose_assign_owner", { subscription_ids: ["sub_a"], owner: "ana" });
    expect(vague.error).toMatch(/More than one person/);
    const nobody = await run(tools(), "propose_assign_owner", { subscription_ids: ["sub_a"], owner: "Zeno" });
    expect(nobody.error).toMatch(/Nobody in the team/);
    expect(proposals).toEqual([]);
    await run(tools(), "propose_assign_owner", { subscription_ids: ["sub_a"], owner: "luca@acme.test" });
    expect(proposals).toEqual([{ kind: "assignOwner", ids: ["sub_a"], names: ["Figma"], ownerId: "m3", ownerName: "Luca Verdi" }]);
  });

  it("prepares a new expense with sensible defaults, rounded to cents", async () => {
    await run(tools(), "propose_add_expense", { description: "Taxi", amount: 23.456, currency: "EUR", expense_date: "2026-11-28" });
    expect(proposals).toEqual([
      { kind: "addExpense", expense: { description: "Taxi", amount: 23.46, currency: "EUR", expenseDate: "2026-11-28", supplierName: null, category: "OTHER", status: "PAID" } },
    ]);
  });

  it("stops at the limit of proposals per answer", async () => {
    const list = tools("EDITOR", "PRO", 1);
    await run(list, "propose_mark_subscriptions_reviewed", { subscription_ids: ["sub_a"] });
    const second = await run(list, "propose_mark_subscriptions_reviewed", { subscription_ids: ["sub_b"] });
    expect(second.error).toMatch(/At most/);
    expect(proposals).toHaveLength(1);
  });
});
