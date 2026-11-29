-- The cancellation card on a subscription: notice term, how to cancel, and the
-- alert that fires on the cancellation deadline instead of the renewal.
CREATE TYPE "CancelMethod" AS ENUM ('PORTAL', 'EMAIL', 'PEC', 'LETTER', 'OTHER');

ALTER TABLE "SaasSubscription"
  ADD COLUMN "noticeDays" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "cancelMethod" "CancelMethod";

ALTER TYPE "AlertType" ADD VALUE 'CANCEL_DEADLINE';
