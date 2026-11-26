-- Alert text in the reader's language (26 Nov 2026): a message key plus raw
-- values (amounts, dates, names), written out when the alert is shown.
-- title/message keep the English text as the fallback for older rows.

-- AlterTable
ALTER TABLE "Alert" ADD COLUMN "copyKey" TEXT,
ADD COLUMN "copyParams" JSONB;
