-- Duplicates: the same invoice file is refused, look-alike expenses are flagged.
ALTER TABLE "Invoice" ADD COLUMN "fileHash" TEXT;
ALTER TABLE "Expense" ADD COLUMN "duplicateOk" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "Invoice_organizationId_fileHash_idx" ON "Invoice"("organizationId", "fileHash");
