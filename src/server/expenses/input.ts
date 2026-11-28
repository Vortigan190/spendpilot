// What an expense may be created or edited with. Shared by the app (tRPC) and
// the public API, so both accept exactly the same values.
import { z } from "zod";
import { EXPENSE_CATEGORIES, EXPENSE_STATUSES, EXPENSE_TYPES, PAYMENT_METHODS } from "./rules";

/** A calendar day ("2026-11-27"), kept as UTC midnight. */
export const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .transform((s) => new Date(`${s}T00:00:00Z`))
  .refine((d) => !Number.isNaN(d.getTime()));

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v ? v : null));

export const expenseFields = z.object({
  description: z.string().trim().min(1).max(200),
  /** Typed name: an existing supplier, or a new one created on save. */
  supplierName: optionalText(120),
  departmentId: z.string().cuid().nullable().optional(),
  /** The project or client it is for. */
  projectId: z.string().cuid().nullable().optional(),
  category: z.enum(EXPENSE_CATEGORIES),
  type: z.enum(EXPENSE_TYPES),
  amount: z.number().positive().max(100_000_000),
  vatAmount: z.number().nonnegative().max(100_000_000).nullable().optional(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  expenseDate: day,
  dueDate: day.nullable().optional(),
  paidAt: day.nullable().optional(),
  status: z.enum(EXPENSE_STATUSES),
  paymentMethod: z.enum(PAYMENT_METHODS).nullable().optional(),
  invoiceNumber: optionalText(60),
  employeeName: optionalText(120),
  notes: optionalText(2000),
  /** The supplier's VAT number as read from an e-invoice: saved on the supplier if it has none yet. */
  supplierVatNumber: optionalText(40),
});

export type ExpenseFields = z.infer<typeof expenseFields>;

/** VAT can't exceed the gross amount; a payment date only means something once paid. */
export function toExpenseData(input: ExpenseFields, supplierId: string | null) {
  // The typed supplier name has become supplierId by now.
  const f = Object.fromEntries(Object.entries(input).filter(([k]) => k !== "supplierName" && k !== "supplierVatNumber")) as Omit<
    ExpenseFields,
    "supplierName" | "supplierVatNumber"
  >;
  return {
    ...f,
    supplierId,
    departmentId: f.departmentId ?? null,
    projectId: f.projectId ?? null,
    vatAmount: f.vatAmount ?? null,
    dueDate: f.dueDate ?? null,
    paymentMethod: f.paymentMethod ?? null,
    // Logged as paid with no date: it was paid when it happened.
    paidAt: f.status === "PAID" ? (f.paidAt ?? f.expenseDate) : null,
  };
}

export const vatFits = (f: { amount: number; vatAmount?: number | null }) => f.vatAmount == null || f.vatAmount <= f.amount;
