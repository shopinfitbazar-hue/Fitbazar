ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'CANCELLATION_REVIEW';

ALTER TABLE "Product" ADD COLUMN "archivedAt" TIMESTAMP(3);
CREATE INDEX "Product_vendorId_archivedAt_status_idx" ON "Product"("vendorId", "archivedAt", "status");

CREATE TABLE "OrderStatusEvent" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "actorUserId" TEXT,
    "actorRole" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "fromStatus" "OrderStatus",
    "toStatus" "OrderStatus",
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OrderStatusEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "OrderStatusEvent_orderId_createdAt_idx" ON "OrderStatusEvent"("orderId", "createdAt");
CREATE INDEX "OrderStatusEvent_actorUserId_createdAt_idx" ON "OrderStatusEvent"("actorUserId", "createdAt");
CREATE INDEX "OrderStatusEvent_action_createdAt_idx" ON "OrderStatusEvent"("action", "createdAt");

ALTER TABLE "OrderStatusEvent" ADD CONSTRAINT "OrderStatusEvent_orderId_fkey"
FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OrderStatusEvent" ADD CONSTRAINT "OrderStatusEvent_actorUserId_fkey"
FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "OrderStatusEvent" ("id", "orderId", "actorRole", "action", "toStatus", "createdAt")
SELECT 'baseline_' || md5("id"), "id", 'SYSTEM', 'HISTORY_BASELINE', "status", "updatedAt"
FROM "Order";
