import { NextResponse } from "next/server";
import { VendorAccessRequestStatus } from "@prisma/client";
import { requireAdminSession } from "@/lib/server-auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const auth = await requireAdminSession();
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });
    }

    const include = {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
            createdAt: true,
            vendorProfile: {
              select: {
                id: true,
                shopName: true,
                slug: true,
                isApproved: true,
                isSuspended: true,
                deletedAt: true,
                _count: { select: { products: true, orders: true } },
              },
            },
          },
        },
        vendor: { select: { id: true, shopName: true, slug: true } },
        reviewedBy: { select: { id: true, name: true, email: true } },
      } as const;
    const [pendingRequests, reviewedRequests] = await Promise.all([
      prisma.vendorAccessRequest.findMany({
        where: { status: VendorAccessRequestStatus.PENDING },
        take: 200,
        orderBy: { createdAt: "desc" },
        include,
      }),
      prisma.vendorAccessRequest.findMany({
        where: { status: { in: [VendorAccessRequestStatus.APPROVED, VendorAccessRequestStatus.REJECTED] } },
        take: 100,
        orderBy: { createdAt: "desc" },
        include,
      }),
    ]);
    const requests = [...pendingRequests, ...reviewedRequests];

    return NextResponse.json({ requests }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Unable to load vendor access requests", error);
    return NextResponse.json({ error: "Could not load vendor access requests." }, { status: 500 });
  }
}
