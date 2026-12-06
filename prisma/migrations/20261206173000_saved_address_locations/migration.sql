ALTER TABLE "Address"
  ADD COLUMN "label" TEXT NOT NULL DEFAULT 'HOME',
  ADD COLUMN "additionalDetails" TEXT,
  ADD COLUMN "pincode" TEXT,
  ADD COLUMN "latitude" DOUBLE PRECISION,
  ADD COLUMN "longitude" DOUBLE PRECISION,
  ADD COLUMN "deliveryInstructions" TEXT;

CREATE INDEX "Address_userId_isDefault_createdAt_idx"
  ON "Address"("userId", "isDefault", "createdAt");
