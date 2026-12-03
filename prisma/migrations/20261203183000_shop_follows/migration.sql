CREATE TABLE "ShopFollow" (
 "vendorId" TEXT NOT NULL REFERENCES "Vendor"("id") ON DELETE CASCADE,
 "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
 PRIMARY KEY ("vendorId","userId")
);
CREATE INDEX "ShopFollow_userId_idx" ON "ShopFollow"("userId");
