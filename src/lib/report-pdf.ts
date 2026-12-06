import PDFDocument from "pdfkit";
import type { NepalDateRange } from "./report-period";

type ReportOrder = {
  orderNumber: string;
  createdAt: Date;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  totalAmount: number;
  vendor: { shopName: string };
  invoice: { invoiceNumber: string; emailStatus: string } | null;
};

export function buildOrderScopePdf(title: string, range: NepalDateRange, orders: ReportOrder[]) {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 48, info: { Title: title, Author: "Fit Bazar" } });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    const date = new Intl.DateTimeFormat("en-NP", { dateStyle: "medium", timeZone: "Asia/Kathmandu" });
    const amount = new Intl.NumberFormat("en-NP", { style: "currency", currency: "NPR" });
    const sales = orders.reduce((sum, order) => (
      order.status === "DELIVERED" && ["PAID", "VERIFIED", "COMPLETED"].includes(order.paymentStatus) ? sum + order.totalAmount : sum
    ), 0);
    doc.fillColor("#101b31").font("Helvetica-Bold").fontSize(19).text("FIT BAZAR");
    doc.moveDown(0.4).fontSize(14).text(title);
    doc.moveDown(0.6).font("Helvetica").fontSize(10).text(`Nepal time: ${range.startDate} through ${range.endDate}`);
    doc.text(`${orders.length} orders  |  Verified delivered sales: ${amount.format(sales)}`);
    for (const order of orders) {
      if (doc.y > doc.page.height - doc.page.margins.bottom - 84) doc.addPage();
      doc.moveDown(0.9).fillColor("#101b31").font("Helvetica-Bold").fontSize(11)
        .text(`${order.orderNumber}  |  ${order.vendor.shopName}`);
      doc.font("Helvetica").fontSize(10).fillColor("#566273")
        .text(`${date.format(order.createdAt)}  |  ${order.status}  |  ${amount.format(order.totalAmount)}`)
        .text(`Payment: ${order.paymentMethod} / ${order.paymentStatus}`)
        .text(order.invoice ? `Invoice: ${order.invoice.invoiceNumber} / Email: ${order.invoice.emailStatus}` : "Invoice: Not issued");
    }
    if (!orders.length) doc.moveDown().text("No orders match the selected dates.");
    doc.end();
  });
}

export function buildAdminReportPdf(title: string, range: NepalDateRange, metrics: Record<string, unknown>) {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 48, info: { Title: title, Author: "Fit Bazar" } });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));

    const vendors = metrics.vendors as Record<string, number>;
    const customers = metrics.customers as Record<string, number>;
    const products = metrics.products as Record<string, number>;
    const orders = metrics.orders as Record<string, number | Record<string, number>>;
    const activity = metrics.activity as Record<string, number | string>;
    const fulfillment = metrics.fulfillment as Record<string, number> | undefined;
    const payments = orders.paymentMethods as Record<string, number>;

    doc.fillColor("#101b31").font("Helvetica-Bold").fontSize(19).text("FIT BAZAR", { align: "left" });
    doc.moveDown(0.2).fontSize(14).text(title);
    doc.font("Helvetica").fontSize(10).fillColor("#566273")
      .text(`Nepal time period: ${range.startDate} through ${range.endDate}`)
      .text(`Generated: ${new Intl.DateTimeFormat("en-NP", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kathmandu" }).format(new Date())}`);

    const sections: Array<[string, Array<[string, string | number]>]> = [
      ["Vendors", [["All vendor records", vendors.total], ["New vendors", vendors.new], ["Active approved shops", vendors.active], ["Suspended shops", vendors.suspended], ["Removed from public platform", vendors.deleted]]],
      ["Customers and products", [["Customers", customers.total], ["New customers", customers.new], ["Products", products.total], ["Active products", products.active], ["New products", products.new]]],
      ["Orders and sales", [["Order records", orders.total as number], ["Pending", orders.pending as number], ["Accepted / processing", orders.accepted as number], ["Cancelled", orders.cancelled as number], ["Delivered", orders.completed as number], ["Verified completed sales (NPR)", orders.verifiedSalesNpr as number], ["COD orders", payments.COD ?? 0], ["Vendor QR orders", payments.SHOP_QR ?? 0], ["Verified payments (NPR)", orders.verifiedPaymentsNpr as number], ["Unverified pending payments (NPR)", orders.pendingPaymentsNpr as number]]],
      ["Activity and administration", [["Shop visits", activity.shopVisits as number], ["Product page views", activity.productViews as number], ["WhatsApp clicks", activity.whatsappClicks as number], ["TikTok clicks", activity.tiktokClicks as number], ["Logged admin actions", activity.adminActions as number], ["System error metrics", String(activity.systemErrors)]]],
    ];
    if (fulfillment) sections.push(["Fulfillment and invoicing", [
      ["Vendor acceptances", fulfillment.accepted],
      ["Vendor declines", fulfillment.declined],
      ["Cancellations approved", fulfillment.cancellationsApproved],
      ["Cancellations rejected", fulfillment.cancellationsRejected],
      ["Invoices issued", fulfillment.invoicesIssued],
      ["Invoice emails accepted by provider", fulfillment.invoiceEmailsSent],
      ["Failed invoice email attempts", fulfillment.invoiceEmailFailures],
    ]]);

    for (const [heading, rows] of sections) {
      doc.moveDown(1).fillColor("#a47a35").font("Helvetica-Bold").fontSize(12).text(heading);
      doc.moveDown(0.25);
      for (const [label, value] of rows) {
        doc.fillColor("#202a39").font("Helvetica").fontSize(10).text(label, { continued: true, width: 390 });
        doc.font("Helvetica-Bold").text(String(value), { align: "right" });
      }
    }

    doc.moveDown(1.2).font("Helvetica").fontSize(8).fillColor("#6b7280")
      .text("Sales include delivered orders with a recorded verified payment only. Enquiries and pending orders are not counted as sales.")
      .text("Personal contact details are intentionally excluded. Metrics without reliable source data are marked unavailable.");
    doc.end();
  });
}
