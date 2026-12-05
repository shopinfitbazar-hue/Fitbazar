import PDFDocument from "pdfkit";
import type { NepalDateRange } from "./report-period";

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
