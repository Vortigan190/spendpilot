-- The workspace's own currency, for totals across currencies.
ALTER TABLE "Organization" ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'EUR';
