-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN "actorName" TEXT;

-- Existing entries: copy the name of everyone still in the workspace.
UPDATE "AuditLog" AS a
SET "actorName" = COALESCE(m."name", m."email")
FROM "Member" AS m
WHERE a."memberId" = m."id";

-- People who joined and have since left: their removal entry kept the email.
UPDATE "AuditLog" AS a
SET "actorName" = r."metadata"->>'email'
FROM "AuditLog" AS r
WHERE a."action" = 'member.joined' AND a."memberId" IS NULL AND a."actorName" IS NULL
  AND r."organizationId" = a."organizationId" AND r."entityId" = a."entityId"
  AND r."action" IN ('member.removed', 'member.account_deleted');
