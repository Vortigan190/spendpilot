-- The quarterly "do you still use it?" check: the owner's answer, kept on the
-- subscription, and the in-app alert that asks.
CREATE TYPE "UsageLevel" AS ENUM ('ACTIVE', 'LOW', 'NONE');

ALTER TABLE "SaasSubscription"
  ADD COLUMN "usageLevel" "UsageLevel",
  ADD COLUMN "usageCheckedAt" TIMESTAMP(3);

ALTER TYPE "AlertType" ADD VALUE 'USAGE_CHECK';
