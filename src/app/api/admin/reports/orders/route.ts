import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/server-auth";
import { parseNepalDateRange } from "@/lib/report-period";
import { buildOrderScopePdf } from "@/lib/report-pdf";

export const dynamic = "force-dynamic";
const exportLimit = 250;
const identifier = /^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/;

export async function GET(request: Request) {
  try {
    const auth = await requireAdminSession();
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });

    const query = new URL(request.url).searchParams;
    const range = parseNepalDateRange(query.get("startDate"), query.get("endDate"));
    const shopSlug = query.get("shop")?.trim();
    const orderNumber = query.get("order")?.trim();
    if (!range || (!shopSlug && !orderNumber) || (shopSlug && !identifier.test(shopSlug)) || (orderNumber && !identifier.test(orderNumber))) {
      return NextResponse.json({ error: "Enter a valid date range and a shop slug or order number." }, { status: 400 });
    }

    const shop = shopSlug ? await prisma.vendor.findUnique({ where: { slug: shopSlug }, select: { id: true, shopName: true } }) : null;
    if (shopSlug && !shop) return NextResponse.json({ error: "No shop matches that slug." }, { status: 404 });

    const orders = await prisma.order.findMany({
      where: {
        createdAt: { gte: range.periodStart, lt: range.periodEnd },
        ...(shop ? { vendorId: shop.id } : {}),
        ...(orderNumber ? { orderNumber } : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: exportLimit + 1,
      select: {
        id: true, orderNumber: true, createdAt: true, status: true, paymentMethod: true, paymentStatus: true,
        totalAmount: true, vendor: { select: { shopName: true } },
        invoice: { select: { invoiceNumber: true, emailStatus: true } },
      },
    });
    if (orders.length > exportLimit) return NextResponse.json({ error: "Choose a shorter date range to export up to 250 orders." }, { status: 422 });
    if (orderNumber && !orders.length) return NextResponse.json({ error: "No order matches that number and date range." }, { status: 404 });

    const pdf = await buildOrderScopePdf(orderNumber ? `Order report: ${orderNumber}` : `Shop orders: ${shop?.shopName}`, range, orders);
    await prisma.adminActionLog.create({ data: {
      actorUserId: auth.session.user.id,
      action: "ORDER_REPORT_EXPORTED",
      entityType: orderNumber ? "ORDER" : "VENDOR",
      entityId: orderNumber ? orders[0]?.id : shop?.id,
      details: { shopSlug: shopSlug || null, orderNumber: orderNumber || null, startDate: range.startDate, endDate: range.endDate, count: orders.length },
    } });
    return new Response(new Uint8Array(pdf), { headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="fit-bazar-orders-${orderNumber || shopSlug}-${range.startDate}.pdf"`,
      "Cache-Control": "private, no-store",
    } });
  } catch (error) {
    console.error("Error exporting scoped order report", error);
    return NextResponse.json({ error: "Could not export the order report." }, { status: 500 });
  }
}
