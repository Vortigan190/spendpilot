// What the assistant can prepare. It never changes anything itself: each of
// these is a proposal shown under its answer, and it happens only when the
// person confirms, through the same endpoints (and the same permission
// checks) as the buttons in the app.

export interface ProposedExpense {
  description: string;
  amount: number;
  currency: string;
  /** YYYY-MM-DD */
  expenseDate: string;
  supplierName: string | null;
  category: string;
  status: "PLANNED" | "INVOICED" | "PAID";
}

export type AssistantProposal =
  | { kind: "markReviewed"; ids: string[]; names: string[] }
  | { kind: "assignOwner"; ids: string[]; names: string[]; ownerId: string; ownerName: string }
  | { kind: "markPaid"; items: { id: string; description: string; amount: number; currency: string; date: string }[] }
  | { kind: "addExpense"; expense: ProposedExpense };

/** Most records one proposal can touch: enough for "everything renewing this month", small enough to read before confirming. */
export const MAX_PROPOSAL_ITEMS = 50;
/** Proposals per answer. */
export const MAX_PROPOSALS = 4;

/** How many records a proposal touches. */
export const proposalSize = (p: AssistantProposal) => (p.kind === "markPaid" ? p.items.length : p.kind === "addExpense" ? 1 : p.ids.length);
