CREATE TABLE "OrderInvoice" (
    "id" TEXT NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "pdfBytes" BYTEA,
    "emailStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "emailAttempts" INTEGER NOT NULL DEFAULT 0,
    "emailSentAt" TIMESTAMP(3),
    "lastEmailError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OrderInvoice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OrderInvoiceEmailAttempt" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "attemptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OrderInvoiceEmailAttempt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OrderInvoice_invoiceNumber_key" ON "OrderInvoice"("invoiceNumber");
CREATE UNIQUE INDEX "OrderInvoice_orderId_key" ON "OrderInvoice"("orderId");
CREATE INDEX "OrderInvoice_vendorId_createdAt_idx" ON "OrderInvoice"("vendorId", "createdAt");
CREATE INDEX "OrderInvoice_customerId_createdAt_idx" ON "OrderInvoice"("customerId", "createdAt");
CREATE INDEX "OrderInvoice_emailStatus_updatedAt_idx" ON "OrderInvoice"("emailStatus", "updatedAt");
CREATE INDEX "OrderInvoiceEmailAttempt_invoiceId_attemptedAt_idx" ON "OrderInvoiceEmailAttempt"("invoiceId", "attemptedAt");

ALTER TABLE "OrderInvoice"
  ADD CONSTRAINT "OrderInvoice_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "OrderInvoice_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "OrderInvoice_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OrderInvoiceEmailAttempt"
  ADD CONSTRAINT "OrderInvoiceEmailAttempt_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "OrderInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
