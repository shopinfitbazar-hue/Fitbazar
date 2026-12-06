import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { NepalDateRange } from "./report-period";
import { buildAdminReportPdf } from "./report-pdf";

export { getPreviousNepalDayRange, parseNepalDateRange } from "./report-period";

export const ADMIN_REPORT_TYPES = ["DAILY", "WEEKLY", "MONTHLY", "CUSTOM"] as const;
export type AdminReportType = (typeof ADMIN_REPORT_TYPES)[number];

function countFor(rows: Array<{ status?: string; paymentMethod?: string; paymentStatus?: string; _count: { _all: number } }>, key: string) {
  return rows.find((row) => row.status === key || row.paymentMethod === key || row.paymentStatus === key)?._count._all ?? 0;
}

export async function generateAdminReport(input: {
  reportType: AdminReportType;
  range: NepalDateRange;
  generatedByUserId?: string;
}) {
  const { range, reportType } = input;
  const createdAt = { gte: range.periodStart, lt: range.periodEnd };
  const verifiedStatuses = ["PAID", "VERIFIED", "COMPLETED"];
  const [
    vendorTotal,
    newVendors,
    activeVendors,
    suspendedVendors,
    deletedVendors,
    customerTotal,
    newCustomers,
    productTotal,
    activeProducts,
    newProducts,
    orderStatuses,
    paymentMethods,
    verifiedSales,
    verifiedPayments,
    pendingPayments,
    shopVisits,
    productViews,
    whatsappClicks,
    tiktokClicks,
    adminActions,
    orderEvents,
    invoicesIssued,
    invoiceMailAttempts,
  ] = await Promise.all([
    prisma.vendor.count(),
    prisma.vendor.count({ where: { createdAt } }),
    prisma.vendor.count({ where: { deletedAt: null, isApproved: true, isSuspended: false } }),
    prisma.vendor.count({ where: { deletedAt: null, isSuspended: true } }),
    prisma.vendor.count({ where: { deletedAt: { not: null } } }),
    prisma.user.count({ where: { role: "CUSTOMER" } }),
    prisma.user.count({ where: { role: "CUSTOMER", createdAt } }),
    prisma.product.count(),
    prisma.product.count({ where: { status: "ACTIVE", isActive: true, vendor: { deletedAt: null, isApproved: true, isSuspended: false } } }),
    prisma.product.count({ where: { createdAt } }),
    prisma.order.groupBy({ by: ["status"], where: { createdAt }, _count: { _all: true } }),
    prisma.order.groupBy({ by: ["paymentMethod"], where: { createdAt }, _count: { _all: true } }),
    prisma.order.aggregate({ where: { createdAt, status: "DELIVERED", paymentStatus: { in: verifiedStatuses } }, _sum: { totalAmount: true } }),
    prisma.order.aggregate({ where: { createdAt, paymentStatus: { in: verifiedStatuses } }, _sum: { totalAmount: true } }),
    prisma.order.aggregate({ where: { createdAt, paymentStatus: "PENDING" }, _sum: { totalAmount: true } }),
    prisma.analyticsEvent.count({ where: { createdAt, eventType: "SHOP_VISIT" } }),
    prisma.analyticsEvent.count({ where: { createdAt, eventType: "page_view", path: { startsWith: "/products/" } } }),
    prisma.analyticsEvent.count({ where: { createdAt, eventType: { in: ["SHOP_WHATSAPP", "PRODUCT_WHATSAPP"] } } }),
    prisma.analyticsEvent.count({ where: { createdAt, eventType: { in: ["SHOP_TIKTOK", "PRODUCT_TIKTOK"] } } }),
    prisma.adminActionLog.count({ where: { createdAt } }),
    prisma.orderStatusEvent.groupBy({ by: ["action"], where: {
      createdAt,
      action: { in: ["VENDOR_ACCEPTED", "VENDOR_DECLINED", "CANCELLATION_APPROVED", "CANCELLATION_REJECTED"] },
    }, _count: { _all: true } }),
    prisma.orderInvoice.count({ where: { createdAt } }),
    prisma.orderInvoiceEmailAttempt.groupBy({ by: ["status"], where: { attemptedAt: createdAt }, _count: { _all: true } }),
  ]);

  const statusCount = (status: string) => countFor(orderStatuses, status);
  const eventCount = (action: string) => orderEvents.find((event) => event.action === action)?._count._all ?? 0;
  const metrics = {
    vendors: { total: vendorTotal, new: newVendors, active: activeVendors, suspended: suspendedVendors, deleted: deletedVendors },
    customers: { total: customerTotal, new: newCustomers },
    products: { total: productTotal, active: activeProducts, new: newProducts },
    orders: {
      total: orderStatuses.reduce((sum, row) => sum + row._count._all, 0),
      pending: statusCount("PENDING"),
      accepted: ["RECEIVED", "PACKED", "HANDED_TO_DELIVERY"].reduce((sum, key) => sum + statusCount(key), 0),
      cancelled: statusCount("CANCELLED"),
      completed: statusCount("DELIVERED"),
      verifiedSalesNpr: verifiedSales._sum.totalAmount ?? 0,
      verifiedPaymentsNpr: verifiedPayments._sum.totalAmount ?? 0,
      pendingPaymentsNpr: pendingPayments._sum.totalAmount ?? 0,
      paymentMethods: Object.fromEntries(paymentMethods.map((row) => [row.paymentMethod, row._count._all])),
    },
    activity: {
      shopVisits,
      productViews,
      whatsappClicks,
      tiktokClicks,
      adminActions,
      systemErrors: "Unavailable",
    },
    fulfillment: {
      accepted: eventCount("VENDOR_ACCEPTED"),
      declined: eventCount("VENDOR_DECLINED"),
      cancellationsApproved: eventCount("CANCELLATION_APPROVED"),
      cancellationsRejected: eventCount("CANCELLATION_REJECTED"),
      invoicesIssued,
      invoiceEmailsSent: countFor(invoiceMailAttempts, "SENT"),
      invoiceEmailFailures: countFor(invoiceMailAttempts, "FAILED"),
    },
  };

  const pdf = await buildAdminReportPdf(`${reportType[0]}${reportType.slice(1).toLowerCase()} platform report`, range, metrics);
  const pdfBytes = new Uint8Array(pdf.byteLength);
  pdfBytes.set(pdf);
  return prisma.$transaction(async (tx) => {
    const report = await tx.adminReport.upsert({
      where: {
        reportType_periodStart_periodEnd: {
          reportType,
          periodStart: range.periodStart,
          periodEnd: range.periodEnd,
        },
      },
      create: {
        reportType,
        periodStart: range.periodStart,
        periodEnd: range.periodEnd,
        status: "READY",
        metrics: metrics as Prisma.InputJsonValue,
        pdf: pdfBytes,
        generatedByUserId: input.generatedByUserId,
      },
      update: {
        status: "READY",
        metrics: metrics as Prisma.InputJsonValue,
        pdf: pdfBytes,
        generationError: null,
        generatedByUserId: input.generatedByUserId,
        generatedAt: new Date(),
      },
      select: { id: true, reportType: true, periodStart: true, periodEnd: true, status: true, generatedAt: true },
    });

    if (input.generatedByUserId) {
      await tx.adminActionLog.create({
        data: {
          actorUserId: input.generatedByUserId,
          action: "REPORT_GENERATED",
          entityType: "ADMIN_REPORT",
          entityId: report.id,
          details: { reportType, startDate: range.startDate, endDate: range.endDate },
        },
      });
    }

    return report;
  });
}

export async function recordAdminReportFailure(input: {
  reportType: AdminReportType;
  range: NepalDateRange;
  generatedByUserId?: string;
}) {
  return prisma.adminReport.upsert({
    where: {
      reportType_periodStart_periodEnd: {
        reportType: input.reportType,
        periodStart: input.range.periodStart,
        periodEnd: input.range.periodEnd,
      },
    },
    create: {
      reportType: input.reportType,
      periodStart: input.range.periodStart,
      periodEnd: input.range.periodEnd,
      status: "FAILED",
      metrics: {},
      generationError: "Report generation failed. Retry the selected range.",
      generatedByUserId: input.generatedByUserId,
    },
    update: {
      status: "FAILED",
      metrics: {},
      pdf: null,
      generationError: "Report generation failed. Retry the selected range.",
      generatedByUserId: input.generatedByUserId,
      generatedAt: new Date(),
    },
    select: { id: true, reportType: true, periodStart: true, periodEnd: true, status: true, generatedAt: true },
  });
}
