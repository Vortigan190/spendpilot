-- Member language (26 Nov 2026): emails go out from the cron with nobody
-- signed in, so each person's choice of Italian or English is kept here.
-- Null means the default language (Italian).

-- AlterTable
ALTER TABLE "Member" ADD COLUMN "locale" TEXT;
