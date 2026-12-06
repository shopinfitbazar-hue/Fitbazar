CREATE TYPE "VendorAccessRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "VendorAccessRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "vendorId" TEXT,
    "status" "VendorAccessRequestStatus" NOT NULL DEFAULT 'PENDING',
    "shopName" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "district" TEXT,
    "internalNote" TEXT,
    "rejectionReason" TEXT,
    "reviewedByUserId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "VendorAccessRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "VendorAccessRequest_userId_createdAt_idx" ON "VendorAccessRequest"("userId", "createdAt");
CREATE INDEX "VendorAccessRequest_status_createdAt_idx" ON "VendorAccessRequest"("status", "createdAt");
CREATE INDEX "VendorAccessRequest_vendorId_createdAt_idx" ON "VendorAccessRequest"("vendorId", "createdAt");
CREATE UNIQUE INDEX "VendorAccessRequest_one_pending_per_user_key" ON "VendorAccessRequest"("userId") WHERE "status" = 'PENDING';

ALTER TABLE "VendorAccessRequest" ADD CONSTRAINT "VendorAccessRequest_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VendorAccessRequest" ADD CONSTRAINT "VendorAccessRequest_vendorId_fkey"
FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "VendorAccessRequest" ADD CONSTRAINT "VendorAccessRequest_reviewedByUserId_fkey"
FOREIGN KEY ("reviewedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
