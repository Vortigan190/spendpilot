-- The accountant as a guest: read-only, outside the plan's seat count, on the
-- monthly report's mailing list.
ALTER TABLE "Member" ADD COLUMN "isAccountant" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Invitation" ADD COLUMN "isAccountant" BOOLEAN NOT NULL DEFAULT false;
