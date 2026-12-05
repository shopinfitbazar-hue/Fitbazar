import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireMobileCustomer } from "@/lib/mobile-api-auth";
import { MobileAuthError } from "@/lib/mobile-auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const auth = await requireMobileCustomer(request);
    const body = (await request.json().catch(() => ({}))) as { productId?: string };

    if (!body.productId) {
      return NextResponse.json({ error: "productId is required." }, { status: 400 });
    }

    const product = await prisma.product.findFirst({
      where: {
        id: body.productId,
        OR: [
          { status: "ACTIVE", isActive: true },
          { status: "OUT_OF_STOCK" },
        ],
        vendor: {
          isApproved: true,
          isSuspended: false,
          deletedAt: null,
        },
      },
      select: {
        id: true,
        slug: true,
        name: true,
      },
    });

    if (!product) {
      return NextResponse.json({ error: "Product is not available for alerts." }, { status: 404 });
    }

    await prisma.wishlist.upsert({
      where: {
        userId_productId: {
          userId: auth.user.id,
          productId: product.id,
        },
      },
      update: {},
      create: {
        userId: auth.user.id,
        productId: product.id,
      },
    });

    await prisma.notification.create({
      data: {
        userId: auth.user.id,
        title: "Restock alert saved",
        message: `We will notify you when ${product.name} is available again.`,
        type: "RESTOCK_ALERT",
        link: `/products/${product.slug}`,
      },
    }).catch(() => undefined);

    return NextResponse.json({ success: true }, { status: 201 });
  } catch (error) {
    if (error instanceof MobileAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    console.error("Error creating restock alert:", error);
    return NextResponse.json({ error: "Failed to save restock alert." }, { status: 500 });
  }
}
