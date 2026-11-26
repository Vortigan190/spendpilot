-- CSV import of expenses (27 Nov 2026): one row per import, and the link
-- from each expense to the import that created it, so an import can be undone.

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN "importId" TEXT;

-- CreateTable
CREATE TABLE "ExpenseImport" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileHash" TEXT NOT NULL,
    "totalRows" INTEGER NOT NULL,
    "importedRows" INTEGER NOT NULL,
    "skippedRows" INTEGER NOT NULL,
    "mapping" JSONB NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "undoneAt" TIMESTAMP(3),

    CONSTRAINT "ExpenseImport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExpenseImport_organizationId_createdAt_idx" ON "ExpenseImport"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "ExpenseImport_organizationId_fileHash_idx" ON "ExpenseImport"("organizationId", "fileHash");

-- CreateIndex
CREATE INDEX "Expense_importId_idx" ON "Expense"("importId");

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_importId_fkey" FOREIGN KEY ("importId") REFERENCES "ExpenseImport"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseImport" ADD CONSTRAINT "ExpenseImport_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
