-- Budgets (27 Nov 2026): a limit per month, quarter or year on everything,
-- expenses only, subscriptions only, one category or one department, with
-- a warning threshold and two new alert types.

-- AlterEnum
ALTER TYPE "AlertType" ADD VALUE 'BUDGET_WARNING';
ALTER TYPE "AlertType" ADD VALUE 'BUDGET_EXCEEDED';

-- CreateEnum
CREATE TYPE "BudgetScope" AS ENUM ('ALL', 'EXPENSES', 'SUBSCRIPTIONS', 'CATEGORY', 'DEPARTMENT');

-- CreateEnum
CREATE TYPE "BudgetPeriod" AS ENUM ('MONTHLY', 'QUARTERLY', 'YEARLY');

-- CreateTable
CREATE TABLE "Budget" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "scope" "BudgetScope" NOT NULL DEFAULT 'ALL',
    "category" "ExpenseCategory",
    "departmentId" TEXT,
    "period" "BudgetPeriod" NOT NULL DEFAULT 'MONTHLY',
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "warnAt" INTEGER NOT NULL DEFAULT 80,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Budget_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Budget_organizationId_idx" ON "Budget"("organizationId");

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE CASCADE ON UPDATE CASCADE;
