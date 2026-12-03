import { NextResponse } from "next/server";
import { expireExpiredPartnerships } from "@/lib/partner-program";
import { prisma } from "@/lib/prisma";
import { requireVendorRequest } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireVendorRequest(request, { allowPending: true });
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });
    }

    await expireExpiredPartnerships();

    const { vendor } = auth;
    // Nepal has a fixed UTC+05:45 offset; compute the business day independently
    // of whichever timezone the hosting runtime happens to use.
    const now = new Date();
    const nepalNow = new Date(now.getTime() + 345 * 60 * 1000);
    const startOfDay = new Date(Date.UTC(
      nepalNow.getUTCFullYear(),
      nepalNow.getUTCMonth(),
      nepalNow.getUTCDate(),
    ) - 345 * 60 * 1000);

    const weekStart = new Date(startOfDay.getTime() - 6 * 24 * 60 * 60 * 1000);
    const [fullVendor, ordersToday, pendingOrders, todayRevenue, ratings, recentOrders, recentVendorReviews, lowStock, dailySales, topProducts] = await Promise.all([
      prisma.vendor.findUnique({
        where: { id: vendor.id },
        select: {
          id: true,
          shopName: true,
          slug: true,
          isApproved: true,
          isSuspended: true,
          isPartnered: true,
          partnerStatus: true,
          partnerPlan: true,
          partnerExpiresAt: true,
        },
      }),
      prisma.order.count({
        where: {
          vendorId: vendor.id,
          createdAt: { gte: startOfDay },
        },
      }),
      prisma.order.count({
        where: {
          vendorId: vendor.id,
          status: { in: ["PENDING", "RECEIVED", "PACKED"] },
        },
      }),
      prisma.order.aggregate({
        where: {
          vendorId: vendor.id,
          createdAt: { gte: startOfDay },
        },
        _sum: {
          totalAmount: true,
        },
      }),
      prisma.review.aggregate({
        where: {
          product: {
            vendorId: vendor.id,
          },
        },
        _avg: { rating: true },
      }),
      prisma.order.findMany({
        where: { vendorId: vendor.id },
        include: {
          customer: {
            select: {
              name: true,
            },
          },
          items: {
            include: {
              product: {
                select: {
                  name: true,
                  images: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      prisma.vendorReview.findMany({
        where: { vendorId: vendor.id, isVisible: true },
        include: {
          user: {
            select: {
              name: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      prisma.product.findMany({where:{vendorId:vendor.id,isActive:true,stock:{lte:5}},select:{id:true,name:true,images:true,stock:true},orderBy:[{stock:"asc"},{id:"asc"}],take:5}),
      prisma.$queryRaw<Array<{day:string;orders:number;revenue:number}>>`SELECT TO_CHAR("createdAt" AT TIME ZONE 'Asia/Kathmandu', 'YYYY-MM-DD') AS day, COUNT(*)::int AS orders, COALESCE(SUM("totalAmount"), 0)::float AS revenue FROM "Order" WHERE "vendorId" = ${vendor.id} AND "createdAt" >= ${weekStart} GROUP BY 1 ORDER BY 1`,
      prisma.product.findMany({where:{vendorId:vendor.id,isActive:true},select:{id:true,name:true,images:true,price:true,totalSold:true},orderBy:[{totalSold:"desc"},{id:"asc"}],take:5}),
    ]);

    const avgRating = Number((ratings._avg.rating ?? 0).toFixed(1));

    const events = await prisma.analyticsEvent.groupBy({
      by: ["eventType"], where: { path: "/s/" + vendor.id, createdAt: { gte: startOfDay } }, _count: true,
    });
    const contacts = Object.fromEntries(events.map(event => [event.eventType, event._count]));
    return NextResponse.json({
      vendor: fullVendor || vendor,
      stats: {
        todaysRevenue: todayRevenue._sum.totalAmount || 0,
        contacts,
        ordersToday,
        pendingOrders,
        avgRating,
      },
      recentOrders,
      lowStock,
      dailySales,
      topProducts,
      recentReviews: recentVendorReviews,
    });
  } catch (error) {
    console.error("Error fetching vendor stats:", error);
    return NextResponse.json({ error: "Failed to fetch vendor stats" }, { status: 500 });
  }
}
