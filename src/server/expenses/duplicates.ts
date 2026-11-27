// Expenses entered twice: the same invoice typed in by two people, a CSV
// imported over a manual entry, a receipt forwarded twice. Pure, so the
// matching rules are unit-tested.

export interface DupExpense {
  id: string;
  description: string;
  supplierId: string | null;
  amount: number;
  currency: string;
  expenseDate: Date;
  invoiceNumber: string | null;
  status: string;
  duplicateOk: boolean;
}

/** Days apart that still count as "the same day": typing dates by hand drifts. */
export const DATE_SLACK_DAYS = 3;

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "");

const daysApart = (a: Date, b: Date) => Math.abs(a.getTime() - b.getTime()) / 86_400_000;

/** Same supplier and invoice number, or same amount within a few days from the same supplier (or with the same description). */
export function looksSame(a: DupExpense, b: DupExpense): boolean {
  if (a.id === b.id || a.currency.toUpperCase() !== b.currency.toUpperCase()) return false;
  const sameSupplier = !!a.supplierId && a.supplierId === b.supplierId;
  if (sameSupplier && a.invoiceNumber && b.invoiceNumber && norm(a.invoiceNumber) === norm(b.invoiceNumber)) return true;
  if (Math.abs(a.amount - b.amount) >= 0.005) return false;
  if (daysApart(a.expenseDate, b.expenseDate) > DATE_SLACK_DAYS) return false;
  return sameSupplier || (norm(a.description).length > 0 && norm(a.description) === norm(b.description));
}

/**
 * Groups of look-alikes, oldest first inside each group. Cancelled expenses
 * are left out, and a group where everyone was already marked "not a
 * duplicate" is not shown again; a new look-alike brings it back.
 */
export function duplicateGroups<E extends DupExpense>(expenses: E[]): E[][] {
  const live = expenses.filter((e) => e.status !== "CANCELLED");
  const parent = new Map(live.map((e) => [e.id, e.id]));
  const find = (id: string): string => {
    let root = id;
    while (parent.get(root) !== root) root = parent.get(root)!;
    parent.set(id, root);
    return root;
  };
  // Sorted by amount, so only neighbours with the same amount are compared (plus invoice-number matches).
  const byAmount = [...live].sort((x, y) => x.amount - y.amount);
  for (let i = 0; i < byAmount.length; i++) {
    for (let j = i + 1; j < byAmount.length && byAmount[j].amount - byAmount[i].amount < 0.005; j++) {
      if (looksSame(byAmount[i], byAmount[j])) parent.set(find(byAmount[i].id), find(byAmount[j].id));
    }
  }
  const byInvoice = new Map<string, E>();
  for (const e of live) {
    if (!e.supplierId || !e.invoiceNumber) continue;
    const key = `${e.supplierId}:${norm(e.invoiceNumber)}`;
    const other = byInvoice.get(key);
    if (other && looksSame(e, other)) parent.set(find(e.id), find(other.id));
    else byInvoice.set(key, e);
  }

  const groups = new Map<string, E[]>();
  for (const e of live) groups.set(find(e.id), [...(groups.get(find(e.id)) ?? []), e]);
  return [...groups.values()]
    .filter((g) => g.length > 1 && g.some((e) => !e.duplicateOk))
    .map((g) => g.sort((x, y) => x.expenseDate.getTime() - y.expenseDate.getTime()));
}

/** The first look-alike of a new expense among the others, if any. */
export function firstLookAlike<E extends DupExpense>(fresh: DupExpense, others: E[]): E | null {
  return others.find((o) => o.status !== "CANCELLED" && looksSame(fresh, o)) ?? null;
}
