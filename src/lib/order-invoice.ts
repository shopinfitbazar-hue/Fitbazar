import crypto from "node:crypto";
import PDFDocument from "pdfkit";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { buildAbsoluteAppUrl } from "@/lib/app-url";
import { hasConfiguredMailTransport, sendMail } from "@/lib/mailer";
import { FIT_BAZAR_INVOICE_DISCLAIMER } from "@/lib/invoice-terms";

type InvoiceSnapshot = {
  invoiceNumber: string;
  issuedAt: string;
  order: { id: string; orderNumber: string; status: string; paymentMethod: string; paymentStatus: string; paymentReference: string | null };
  vendor: { shopName: string; logo: string | null; address: string | null; district: string | null; zone: string | null; phone: string | null; email: string | null; whatsapp: string | null; panNumber: string | null; paymentQr: string | null };
  customer: { name: string; email: string | null; phone: string | null; address: string; deliveryInstructions: string | null };
  items: Array<{ name: string; quantity: number; size: string | null; color: string | null; price: number; total: number }>;
  totals: { subtotal: number; shipping: number; discount: number; tax: number; total: number };
};

type TransactionClient = Prisma.TransactionClient;

export async function createAcceptedOrderInvoice(tx: TransactionClient, orderId: string) {
  const prior = await tx.orderInvoice.findUnique({ where: { orderId }, select: { id: true } });
  if (prior) return prior.id;

  const order = await tx.order.findUnique({
    where: { id: orderId },
    include: {
      customer: { select: { name: true, email: true, phone: true } },
      vendor: { include: { user: { select: { email: true } } } },
      items: { include: { product: { select: { name: true } } } },
      shopQr: { select: { reference: true } },
    },
  });
  if (!order || order.status !== "RECEIVED") throw new Error("Accepted order was not found while creating its invoice.");

  const deliveryAddress = order.deliveryAddress && typeof order.deliveryAddress === "object" && !Array.isArray(order.deliveryAddress)
    ? order.deliveryAddress as Record<string, unknown>
    : {};
  const subtotal = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const shipping = Number(deliveryAddress.shippingAmount || 0);
  const discount = Number(deliveryAddress.couponDiscount || 0);
  const invoiceNumber = `FB-INV-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const snapshot: InvoiceSnapshot = {
    invoiceNumber,
    issuedAt: new Date().toISOString(),
    order: {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      paymentReference: order.shopQr?.reference || order.paymentReference,
    },
    vendor: {
      shopName: order.vendor.shopName,
      logo: order.vendor.logo,
      address: order.vendor.address,
      district: order.vendor.district,
      zone: order.vendor.zone,
      phone: order.vendor.phone,
      email: order.vendor.user.email,
      whatsapp: order.vendor.whatsapp,
      panNumber: order.vendor.panNumber,
      paymentQr: order.vendor.paymentQr,
    },
    customer: {
      name: safeText(deliveryAddress.name, order.customer.name || "Customer"),
      email: order.customer.email,
      phone: safeText(deliveryAddress.phone, order.customer.phone || "") || null,
      address: [deliveryAddress.line1, deliveryAddress.district, deliveryAddress.zone, deliveryAddress.pincode]
        .concat(typeof deliveryAddress.additionalDetails === "string" ? [deliveryAddress.additionalDetails] : [])
        .filter((part): part is string => typeof part === "string" && Boolean(part.trim()))
        .join(", "),
      deliveryInstructions: typeof deliveryAddress.deliveryInstructions === "string" ? deliveryAddress.deliveryInstructions : null,
    },
    items: order.items.map((item) => ({
      name: item.product.name,
      quantity: item.quantity,
      size: item.size,
      color: item.color,
      price: item.price,
      total: item.price * item.quantity,
    })),
    totals: { subtotal, shipping, discount, tax: 0, total: order.totalAmount },
  };

  const invoice = await tx.orderInvoice.create({
    data: { invoiceNumber, orderId: order.id, vendorId: order.vendorId, customerId: order.customerId, snapshot },
    select: { id: true },
  });
  return invoice.id;
}

function snapshotOf(value: unknown): InvoiceSnapshot {
  return value as InvoiceSnapshot;
}

function money(value: number) {
  return `NPR ${value.toLocaleString("en-NP", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function safeText(value: unknown, fallback = "") {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

async function fetchVendorLogo(value: string | null) {
  if (!value) return null;
  try {
    const logoUrl = new URL(value);
    if (logoUrl.protocol !== "https:" || logoUrl.hostname !== "res.cloudinary.com" || !logoUrl.pathname.includes("/image/upload/")) return null;
    logoUrl.pathname = logoUrl.pathname.replace("/image/upload/", "/image/upload/f_png,w_320,c_limit/");
    const response = await fetch(logoUrl, { redirect: "error", signal: AbortSignal.timeout(2500) });
    if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    return bytes.length <= 1_000_000 ? bytes : null;
  } catch {
    return null;
  }
}

export async function buildVendorInvoicePdf(snapshotValue: unknown) {
  const snapshot = snapshotOf(snapshotValue);
  const logo = await fetchVendorLogo(snapshot.vendor.logo);

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 44, info: { Title: snapshot.invoiceNumber, Author: snapshot.vendor.shopName } });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));

    const pageWidth = doc.page.width;
    const contentWidth = pageWidth - 88;
    doc.rect(0, 0, pageWidth, 112).fill("#101827");
    if (logo) {
      try { doc.image(logo, 44, 26, { fit: [58, 58] }); } catch { /* Keep a text-only vendor header for unsupported image formats. */ }
    }
    const headerX = logo ? 116 : 44;
    doc.fillColor("#D4AD6B").font("Helvetica-Bold").fontSize(9).text("INVOICE ISSUED BY", headerX, 27);
    doc.fillColor("#FFFFFF").fontSize(19).text(snapshot.vendor.shopName, headerX, 42, { width: contentWidth - (headerX - 44) });
    doc.fillColor("#D4AD6B").fontSize(9).text("Order facilitated through Fit Bazar", headerX, 72);

    let y = 134;
    doc.fillColor("#101827").font("Helvetica-Bold").fontSize(18).text("Vendor Invoice", 44, y);
    doc.font("Helvetica").fontSize(9).fillColor("#566273").text(`Invoice no. ${snapshot.invoiceNumber}`, 44, y + 27);
    doc.text(`Order ${snapshot.order.orderNumber}`, 44, y + 41);
    doc.text(`Issued ${new Date(snapshot.issuedAt).toLocaleString("en-NP", { timeZone: "Asia/Kathmandu" })}`, 44, y + 55);
    doc.text(`Payment: ${snapshot.order.paymentMethod} · ${snapshot.order.paymentStatus}`, 44, y + 69);
    if (snapshot.order.paymentReference) doc.text(`Payment reference: ${snapshot.order.paymentReference}`, 44, y + 83);

    const vendorAddress = [snapshot.vendor.address, snapshot.vendor.district, snapshot.vendor.zone].filter(Boolean).join(", ");
    doc.font("Helvetica-Bold").fontSize(9).fillColor("#101827").text("Vendor", 340, y + 1);
    doc.font("Helvetica").fontSize(9).fillColor("#566273");
    if (vendorAddress) doc.text(vendorAddress, 340, y + 16, { width: 210 });
    if (snapshot.vendor.phone) doc.text(`Phone: ${snapshot.vendor.phone}`, 340, y + 31, { width: 210 });
    if (snapshot.vendor.email) doc.text(`Email: ${snapshot.vendor.email}`, 340, y + 46, { width: 210 });
    if (snapshot.vendor.whatsapp) doc.text(`WhatsApp: ${snapshot.vendor.whatsapp}`, 340, y + 61, { width: 210 });
    if (snapshot.vendor.panNumber) doc.text(`PAN: ${snapshot.vendor.panNumber}`, 340, y + 76, { width: 210 });

    y += 116;
    doc.moveTo(44, y).lineTo(44 + contentWidth, y).strokeColor("#E1E5EA").stroke();
    y += 16;
    doc.font("Helvetica-Bold").fontSize(10).fillColor("#101827").text("Bill to", 44, y);
    doc.font("Helvetica").fontSize(9).fillColor("#566273");
    doc.text(snapshot.customer.name, 44, y + 15);
    if (snapshot.customer.email) doc.text(snapshot.customer.email, 44, y + 29);
    if (snapshot.customer.phone) doc.text(snapshot.customer.phone, 44, y + 43);
    doc.text(snapshot.customer.address || "Delivery address unavailable", 44, y + 57, { width: contentWidth });
    if (snapshot.customer.deliveryInstructions) doc.font("Helvetica-Bold").text(`Delivery instructions: ${snapshot.customer.deliveryInstructions}`, 44, y + 72, { width: contentWidth });

    y += snapshot.customer.deliveryInstructions ? 112 : 96;
    const columns = { item: 44, qty: 360, rate: 408, total: 490 };
    doc.rect(44, y, contentWidth, 23).fill("#F1F3F6");
    doc.fillColor("#566273").font("Helvetica-Bold").fontSize(8)
      .text("ITEM", columns.item + 8, y + 8)
      .text("QTY", columns.qty, y + 8, { width: 35, align: "right" })
      .text("RATE", columns.rate, y + 8, { width: 55, align: "right" })
      .text("TOTAL", columns.total, y + 8, { width: 58, align: "right" });
    y += 30;
    for (const item of snapshot.items) {
      const variant = [item.size, item.color].filter(Boolean).join(" / ");
      const label = variant ? `${item.name} (${variant})` : item.name;
      doc.font("Helvetica").fontSize(9);
      const rowHeight = Math.max(26, doc.heightOfString(label, { width: 290 }) + 10);
      if (y + rowHeight > doc.page.height - 170) {
        doc.addPage();
        y = 48;
      }
      doc.fillColor("#263244").font("Helvetica").fontSize(9).text(label, columns.item + 8, y, { width: 290 });
      doc.text(String(item.quantity), columns.qty, y, { width: 35, align: "right" });
      doc.text(money(item.price), columns.rate, y, { width: 55, align: "right" });
      doc.font("Helvetica-Bold").text(money(item.total), columns.total, y, { width: 58, align: "right" });
      y += rowHeight;
      doc.moveTo(44, y).lineTo(44 + contentWidth, y).strokeColor("#E1E5EA").stroke();
      y += 8;
    }

    y += 8;
    const totalRows: Array<[string, number]> = [
      ["Subtotal", snapshot.totals.subtotal],
      ["Delivery charges", snapshot.totals.shipping],
      ["Discount", -snapshot.totals.discount],
      ["Tax / other charges", snapshot.totals.tax],
    ];
    for (const [label, amount] of totalRows) {
      doc.font("Helvetica").fontSize(9).fillColor("#566273").text(label, 345, y, { width: 110 });
      doc.fillColor("#263244").text(money(amount), 455, y, { width: 92, align: "right" });
      y += 17;
    }
    doc.moveTo(345, y).lineTo(547, y).strokeColor("#B98745").stroke();
    y += 8;
    doc.font("Helvetica-Bold").fontSize(12).fillColor("#101827").text("Final payable", 345, y);
    doc.text(money(snapshot.totals.total), 455, y, { width: 92, align: "right" });

    doc.font("Helvetica").fontSize(7.4);
    const disclaimerHeight = doc.heightOfString(FIT_BAZAR_INVOICE_DISCLAIMER, { width: contentWidth, lineGap: 2 });
    if (y + 42 + disclaimerHeight > doc.page.height - 36) {
      doc.addPage();
      y = 48;
    } else {
      y += 42;
    }
    doc.moveTo(44, y).lineTo(44 + contentWidth, y).strokeColor("#E1E5EA").stroke();
    y += 10;
    doc.font("Helvetica-Bold").fontSize(7.5).fillColor("#101827").text("Fit Bazar Platform Disclaimer", 44, y);
    doc.font("Helvetica").fontSize(7.4).fillColor("#566273").text(FIT_BAZAR_INVOICE_DISCLAIMER.replace("Fit Bazar Platform Disclaimer: ", ""), 44, y + 11, { width: contentWidth, lineGap: 2 });
    doc.end();
  });
}

function renderInvoiceEmail(snapshot: InvoiceSnapshot, invoiceUrl: string) {
  const escape = (text: string) => text.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
  const rows = snapshot.items.map((item) => `<tr><td style="padding:10px;border-bottom:1px solid #e1e5ea">${escape(item.name)} × ${item.quantity}</td><td style="padding:10px;text-align:right;border-bottom:1px solid #e1e5ea">${money(item.total)}</td></tr>`).join("");
  const logo = snapshot.vendor.logo ? `<img src="${escape(snapshot.vendor.logo)}" alt="" width="48" height="48" style="object-fit:contain;border-radius:8px;background:#fff">` : "";
  const amounts = [
    ["Subtotal", snapshot.totals.subtotal],
    ["Delivery charges", snapshot.totals.shipping],
    ["Discount", -snapshot.totals.discount],
    ["Tax / other charges", snapshot.totals.tax],
  ] as const;
  const totals = amounts.map(([label, amount]) => `<tr><td style="padding:5px 12px">${label}</td><td style="padding:5px 12px;text-align:right">${money(amount)}</td></tr>`).join("");
  return `<!doctype html><html><body style="margin:0;background:#f3f5f8;font-family:Arial,sans-serif;color:#101827"><main style="max-width:620px;margin:24px auto;background:#fff;border-top:4px solid #b98745;padding:24px"><header style="display:flex;gap:14px;align-items:center;background:#101827;color:#fff;padding:16px;border-radius:8px">${logo}<div><div style="font-size:11px;color:#d4ad6b">INVOICE ISSUED BY</div><strong style="font-size:20px">${escape(snapshot.vendor.shopName)}</strong><div style="font-size:12px;color:#d4ad6b">Order facilitated through Fit Bazar</div></div></header><h1 style="font-size:21px;margin-bottom:6px">Your order has been accepted</h1><p>Hello ${escape(snapshot.customer.name)}, thank you for ordering from ${escape(snapshot.vendor.shopName)} through Fit Bazar. Your order has been accepted by the vendor. Please find your order invoice attached.</p><p><strong>Invoice ${escape(snapshot.invoiceNumber)}</strong><br>Order ${escape(snapshot.order.orderNumber)} · ${escape(snapshot.order.paymentMethod)} · ${escape(snapshot.order.paymentStatus)}</p><table style="width:100%;border-collapse:collapse">${rows}${totals}<tr><td style="padding:12px;font-weight:bold">Final payable</td><td style="padding:12px;text-align:right">${money(snapshot.totals.total)}</td></tr></table><p><a href="${escape(invoiceUrl)}" style="display:inline-block;background:#101827;color:white;padding:12px 18px;border-radius:6px;text-decoration:none">View or download invoice</a></p><footer style="border-top:1px solid #e1e5ea;padding-top:12px;color:#536071;font-size:11px;line-height:1.55"><strong>Fit Bazar Platform Disclaimer:</strong> ${escape(FIT_BAZAR_INVOICE_DISCLAIMER.replace("Fit Bazar Platform Disclaimer: ", ""))}<p>© ${new Date().getFullYear()} Fit Bazar</p></footer></main></body></html>`;
}

export async function deliverAcceptedOrderInvoice(invoiceId: string) {
  const now = Date.now();
  const staleSendingBefore = new Date(now - 5 * 60_000);
  // The provider's deduplication expires after 24 hours. Leave a safety margin.
  const retryWindow = { gt: new Date(now - 23 * 60 * 60_000) };
  const claimed = await prisma.orderInvoice.updateMany({
    where: {
      id: invoiceId,
      OR: [
        { emailStatus: "PENDING", emailAttempts: 0 },
        { emailStatus: "FAILED", createdAt: retryWindow, emailAttempts: { lt: 5 } },
        { emailStatus: "SENDING", createdAt: retryWindow, updatedAt: { lt: staleSendingBefore }, emailAttempts: { lt: 5 } },
      ],
    },
    data: { emailStatus: "SENDING", emailAttempts: { increment: 1 }, lastEmailError: null },
  });
  if (!claimed.count) return { sent: false, skipped: true };

  const invoice = await prisma.orderInvoice.findUnique({ where: { id: invoiceId }, select: { id: true, invoiceNumber: true, orderId: true, snapshot: true, pdfBytes: true } });
  if (!invoice) return { sent: false, skipped: true };
  const snapshot = snapshotOf(invoice.snapshot);
  const recipient = safeText(snapshot.customer.email);
  let status = "FAILED";
  let error: string | null = null;

  try {
    if (!hasConfiguredMailTransport()) throw new Error("Email service is not configured.");
    if (!recipient) throw new Error("Customer email is unavailable.");
    const pdf = invoice.pdfBytes ? Buffer.from(invoice.pdfBytes) : await buildVendorInvoicePdf(snapshot);
    if (!invoice.pdfBytes) {
      const bytes = new Uint8Array(pdf.length);
      bytes.set(pdf);
      await prisma.orderInvoice.update({ where: { id: invoice.id }, data: { pdfBytes: bytes } });
    }
    const invoiceUrl = buildAbsoluteAppUrl(`/api/orders/${encodeURIComponent(invoice.orderId)}/invoice`);
    const mail = await sendMail({
      to: recipient,
      subject: `Your Order Invoice from ${snapshot.vendor.shopName} | Fit Bazar Order #${snapshot.order.orderNumber}`,
      text: `Hello ${snapshot.customer.name}, your order from ${snapshot.vendor.shopName} has been accepted. Invoice ${snapshot.invoiceNumber} is attached and can be viewed at ${invoiceUrl}. ${FIT_BAZAR_INVOICE_DISCLAIMER}`,
      html: renderInvoiceEmail(snapshot, invoiceUrl),
      attachments: [{ filename: `${snapshot.invoiceNumber}.pdf`, content: pdf, content_type: "application/pdf" }],
      idempotencyKey: `fitbazar-invoice-${invoice.id}`,
    });
    if (!mail.delivered) throw new Error(mail.reason || "Email provider did not deliver the invoice.");
    status = "SENT";
  } catch (caught) {
    error = caught instanceof Error ? caught.message.slice(0, 1000) : "Invoice email delivery failed.";
  }

  await prisma.$transaction([
    prisma.orderInvoiceEmailAttempt.create({ data: { invoiceId, recipient: recipient || "unavailable", status, error } }),
    prisma.orderInvoice.update({
      where: { id: invoiceId },
      data: { emailStatus: status, emailSentAt: status === "SENT" ? new Date() : undefined, lastEmailError: error },
    }),
  ]);
  return { sent: status === "SENT", skipped: false, error };
}

export async function retryPendingInvoiceEmails() {
  if (!hasConfiguredMailTransport()) return 0;
  const now = Date.now();
  const invoices = await prisma.orderInvoice.findMany({
    where: {
      OR: [
        { emailStatus: "PENDING", emailAttempts: 0 },
        { emailStatus: { in: ["FAILED", "SENDING"] }, emailAttempts: { lt: 5 },
          createdAt: { gt: new Date(now - 23 * 60 * 60_000) },
          updatedAt: { lt: new Date(now - 5 * 60_000) } },
      ],
    },
    orderBy: { updatedAt: "asc" },
    select: { id: true },
    take: 8,
  });
  let sent = 0;
  for (const invoice of invoices) {
    const result = await deliverAcceptedOrderInvoice(invoice.id).catch((error) => {
      console.error("Invoice retry failed before recording an outcome", error);
      return null;
    });
    if (result?.sent) sent += 1;
  }
  return sent;
}
