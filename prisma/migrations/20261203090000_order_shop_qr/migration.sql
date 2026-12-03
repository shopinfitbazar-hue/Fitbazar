CREATE TABLE "OrderShopQr" (
  "orderId" TEXT PRIMARY KEY REFERENCES "Order"("id") ON DELETE CASCADE,
  "image" BYTEA NOT NULL CHECK (octet_length("image") BETWEEN 8 AND 524288),
  "mime" TEXT NOT NULL CHECK ("mime" IN ('image/jpeg','image/png')),
  "reference" TEXT
);
