-- AlterTable
ALTER TABLE "Alert" ADD COLUMN     "slackAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "SlackConnection" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "webhookUrl" TEXT NOT NULL,
    "channel" TEXT,
    "teamName" TEXT,
    "configurationUrl" TEXT,
    "locale" TEXT NOT NULL DEFAULT 'it',
    "sendAlerts" BOOLEAN NOT NULL DEFAULT true,
    "sendDigest" BOOLEAN NOT NULL DEFAULT true,
    "sendReport" BOOLEAN NOT NULL DEFAULT true,
    "lastDigestKey" TEXT,
    "lastReportPeriod" TEXT,
    "lastPostedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "connectedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SlackConnection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SlackConnection_organizationId_key" ON "SlackConnection"("organizationId");

-- AddForeignKey
ALTER TABLE "SlackConnection" ADD CONSTRAINT "SlackConnection_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
