-- Suppliers and departments (27 Nov 2026). Expenses had the supplier as
-- free text: each distinct name (per workspace, ignoring case) becomes a
-- Supplier and the expenses are linked to it before the text column goes.

-- CreateTable
CREATE TABLE "Supplier" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "legalName" TEXT,
    "vatNumber" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "website" TEXT,
    "address" TEXT,
    "country" TEXT,
    "defaultCategory" "ExpenseCategory",
    "notes" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Department" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Department_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN "departmentId" TEXT,
ADD COLUMN "supplierId" TEXT;

-- Move the free-text suppliers over. Ids start with "c" so they pass the
-- same id check as generated cuids.
INSERT INTO "Supplier" ("id", "organizationId", "name", "createdAt", "updatedAt")
SELECT 'c' || md5("organizationId" || ':' || lower(trim("supplierName"))), "organizationId", min(trim("supplierName")), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "Expense"
WHERE "supplierName" IS NOT NULL AND trim("supplierName") <> ''
GROUP BY "organizationId", lower(trim("supplierName"));

UPDATE "Expense"
SET "supplierId" = 'c' || md5("organizationId" || ':' || lower(trim("supplierName")))
WHERE "supplierName" IS NOT NULL AND trim("supplierName") <> '';

ALTER TABLE "Expense" DROP COLUMN "supplierName";

-- CreateIndex
CREATE INDEX "Supplier_organizationId_vatNumber_idx" ON "Supplier"("organizationId", "vatNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_organizationId_name_key" ON "Supplier"("organizationId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Department_organizationId_name_key" ON "Department"("organizationId", "name");

-- CreateIndex
CREATE INDEX "Expense_organizationId_supplierId_idx" ON "Expense"("organizationId", "supplierId");

-- CreateIndex
CREATE INDEX "Expense_organizationId_departmentId_idx" ON "Expense"("organizationId", "departmentId");

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Department" ADD CONSTRAINT "Department_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
