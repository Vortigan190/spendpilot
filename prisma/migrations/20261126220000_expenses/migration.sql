-- General expenses (26 Nov 2026): everything a business pays that isn't a
-- SaaS subscription. Overdue is derived (open status + past due date).

-- CreateEnum
CREATE TYPE "ExpenseCategory" AS ENUM ('RENT', 'UTILITIES', 'TRAVEL', 'MEALS', 'SUPPLIES', 'EQUIPMENT', 'SERVICES', 'MARKETING', 'INSURANCE', 'TAXES', 'PAYROLL', 'OTHER');

-- CreateEnum
CREATE TYPE "ExpenseType" AS ENUM ('ONE_TIME', 'PURCHASE', 'OPERATIONAL', 'REIMBURSEMENT', 'OTHER');

-- CreateEnum
CREATE TYPE "ExpenseStatus" AS ENUM ('PLANNED', 'INVOICED', 'PARTIALLY_PAID', 'PAID', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ExpensePaymentMethod" AS ENUM ('BANK_TRANSFER', 'CREDIT_CARD', 'DEBIT_CARD', 'CASH', 'CHECK', 'PAYPAL', 'OTHER');

-- CreateTable
CREATE TABLE "Expense" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "supplierName" TEXT,
    "category" "ExpenseCategory" NOT NULL DEFAULT 'OTHER',
    "type" "ExpenseType" NOT NULL DEFAULT 'ONE_TIME',
    "amount" DECIMAL(12,2) NOT NULL,
    "vatAmount" DECIMAL(12,2),
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "expenseDate" DATE NOT NULL,
    "dueDate" DATE,
    "paidAt" DATE,
    "status" "ExpenseStatus" NOT NULL DEFAULT 'PLANNED',
    "paymentMethod" "ExpensePaymentMethod",
    "invoiceNumber" TEXT,
    "employeeName" TEXT,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Expense_organizationId_expenseDate_idx" ON "Expense"("organizationId", "expenseDate");

-- CreateIndex
CREATE INDEX "Expense_organizationId_status_idx" ON "Expense"("organizationId", "status");

-- CreateIndex
CREATE INDEX "Expense_organizationId_createdAt_idx" ON "Expense"("organizationId", "createdAt");

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Member"("id") ON DELETE SET NULL ON UPDATE CASCADE;
