ALTER TABLE "Vendor" ADD COLUMN "deletedAt" TIMESTAMP(3);

CREATE INDEX "Vendor_isApproved_isSuspended_deletedAt_idx"
ON "Vendor"("isApproved", "isSuspended", "deletedAt");

CREATE TABLE "AdminActionLog" (
    "id" TEXT NOT NULL,
    "actorUserId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AdminActionLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AdminActionLog_entityType_entityId_createdAt_idx"
ON "AdminActionLog"("entityType", "entityId", "createdAt");
CREATE INDEX "AdminActionLog_actorUserId_createdAt_idx"
ON "AdminActionLog"("actorUserId", "createdAt");
CREATE INDEX "AdminActionLog_action_createdAt_idx"
ON "AdminActionLog"("action", "createdAt");
ALTER TABLE "AdminActionLog" ADD CONSTRAINT "AdminActionLog_actorUserId_fkey"
FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "AdminReport" (
    "id" TEXT NOT NULL,
    "reportType" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'READY',
    "metrics" JSONB NOT NULL,
    "pdf" BYTEA,
    "generationError" TEXT,
    "generatedByUserId" TEXT,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AdminReport_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AdminReport_reportType_periodStart_periodEnd_key"
ON "AdminReport"("reportType", "periodStart", "periodEnd");
CREATE INDEX "AdminReport_periodStart_periodEnd_idx"
ON "AdminReport"("periodStart", "periodEnd");
CREATE INDEX "AdminReport_reportType_generatedAt_idx"
ON "AdminReport"("reportType", "generatedAt");
CREATE INDEX "AdminReport_status_generatedAt_idx"
ON "AdminReport"("status", "generatedAt");
ALTER TABLE "AdminReport" ADD CONSTRAINT "AdminReport_generatedByUserId_fkey"
FOREIGN KEY ("generatedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
