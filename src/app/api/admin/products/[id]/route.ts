import { NextResponse } from "next/server";
import { buildAbsoluteAppUrl } from "@/lib/app-url";
import { renderVendorUpdateEmail } from "@/lib/email-templates";
import { hasConfiguredMailTransport, sendMail } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/server-auth";
import { slugify } from "@/lib/slug";
import { deriveProductStatus } from "@/lib/product-status";
import { removeOrDiscontinueProduct } from "@/lib/product-deletion";
import { notifyWishlistRestock } from "@/lib/restock-alerts";
import { revalidateStorefrontCache } from "@/lib/storefront-cache";

export const dynamic = "force-dynamic";

async function buildUniqueSlug(name: string, excludeId: string) {
  const base = slugify(name);
  let slug = base;
  let counter = 1;

  while (true) {
    const existing = await prisma.product.findFirst({
      where: {
        slug,
        id: { not: excludeId },
      },
      select: { id: true },
    });

    if (!existing) return slug;
    counter += 1;
    slug = `${base}-${counter}`;
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminSession();
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });
    }

    const { id } = await params;
    const body = (await request.json()) as {
      isFeatured?: boolean;
      isActive?: boolean;
      status?: string;
      homepageSlot?: string;
      homepagePriority?: number;
    };

    let nextStatus = body.status;
    if (!nextStatus && body.isActive !== undefined) {
      nextStatus = body.isActive ? "ACTIVE" : "HIDDEN";
    }

    const currentProduct = await prisma.product.findUnique({
      where: { id },
      select: {
        stock: true,
        status: true,
        isActive: true,
        archivedAt: true,
      },
    });

    if (!currentProduct) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    if (currentProduct.archivedAt) return NextResponse.json({ error: "Restore this product to draft before editing." }, { status: 409 });

    const derivedStatus =
      nextStatus !== undefined
        ? deriveProductStatus({
            requestedStatus: nextStatus,
            stock: currentProduct.stock,
            isActive: body.isActive,
          })
        : undefined;

    const [product] = await prisma.$transaction([
      prisma.product.update({
        where: { id },
        data: {
        ...(body.isFeatured !== undefined ? { isFeatured: body.isFeatured } : {}),
        ...(body.homepageSlot !== undefined ? { homepageSlot: body.homepageSlot.trim().toUpperCase() || "AUTO" } : {}),
        ...(body.homepagePriority !== undefined ? { homepagePriority: Number(body.homepagePriority || 0) } : {}),
        ...(derivedStatus !== undefined ? { status: derivedStatus, isActive: derivedStatus === "ACTIVE" } : {}),
        ...(derivedStatus === undefined && body.isActive !== undefined ? { isActive: body.isActive } : {}),
        },
        include: {
          vendor: {
            include: {
              user: {
                select: {
                  id: true,
                  email: true,
                },
              },
            },
          },
        },
      }),
      prisma.adminActionLog.create({
        data: {
          actorUserId: auth.session.user.id,
          action: "PRODUCT_MODERATED",
          entityType: "PRODUCT",
          entityId: id,
          details: {
            ...(body.isFeatured !== undefined ? { isFeatured: body.isFeatured } : {}),
            ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
            ...(derivedStatus !== undefined ? { status: derivedStatus } : {}),
            ...(body.homepageSlot !== undefined ? { homepageSlot: body.homepageSlot } : {}),
          },
        },
      }),
    ]);

    if (
      (currentProduct.stock <= 0 || currentProduct.status === "OUT_OF_STOCK" || !currentProduct.isActive) &&
      product.stock > 0 &&
      product.status === "ACTIVE" &&
      product.isActive
    ) {
      await notifyWishlistRestock(product).catch(() => undefined);
    }

    if (derivedStatus && derivedStatus !== currentProduct.status) {
      const title = derivedStatus === "ACTIVE" ? "Product approved" : "Product status updated";
      const message =
        derivedStatus === "ACTIVE"
          ? `${product.name} is approved and visible to customers.`
          : `${product.name} is now ${derivedStatus.toLowerCase().replace(/_/g, " ")}.`;

      await prisma.notification.create({
        data: {
          userId: product.vendor.user.id,
          title,
          message,
          type: "PRODUCT",
          link: "/vendor/products",
        },
      }).catch(() => undefined);

      if (hasConfiguredMailTransport()) {
        await sendMail({
          to: product.vendor.user.email,
          from: process.env.VENDOR_SUPPORT_EMAIL_FROM || "vendorSupport@fitbazar.com",
          subject: `Fit Bazar product update: ${product.name}`,
          text: message,
          html: renderVendorUpdateEmail(product.vendor.shopName, title, message, buildAbsoluteAppUrl("/vendor/products")),
        }).catch(() => undefined);
      }
    }

    revalidateStorefrontCache();

    return NextResponse.json({ product });
  } catch (error) {
    console.error("Error updating admin product:", error);
    return NextResponse.json({ error: "Failed to update product" }, { status: 500 });
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminSession();
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });
    }

    const { id } = await params;
    const body = (await request.json()) as {
      vendorId?: string;
      name?: string;
      category?: string;
      price?: number;
      compareAtPrice?: number;
      stock?: number;
      description?: string;
      sizes?: string[];
      colors?: string[];
      images?: string[];
      isFeatured?: boolean;
      isFestivalSale?: boolean;
      isYearRoundSale?: boolean;
      homepageSlot?: string;
      homepagePriority?: number;
      isActive?: boolean;
      status?: string;
    };

    const existing = await prisma.product.findUnique({
      where: { id },
      select: { id: true, archivedAt: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    if (existing.archivedAt) return NextResponse.json({ error: "Restore this product to draft before editing." }, { status: 409 });

    const price = body.price !== undefined ? Number(body.price) : undefined;
    const compareAtPrice =
      body.compareAtPrice !== undefined
        ? body.compareAtPrice && price !== undefined && body.compareAtPrice > price
          ? body.compareAtPrice
          : null
        : undefined;
    const discountPct =
      price !== undefined && compareAtPrice
        ? Math.round(((compareAtPrice - price) / compareAtPrice) * 100)
        : undefined;

    const nextStock = body.stock !== undefined ? Number(body.stock) : undefined;
    const current = await prisma.product.findUnique({
      where: { id },
      select: { stock: true, status: true, isActive: true },
    });

    const status =
      body.status !== undefined || body.isActive !== undefined || nextStock !== undefined
        ? deriveProductStatus({
            requestedStatus: body.status ?? current?.status,
            stock: nextStock ?? current?.stock ?? 0,
            isActive: body.isActive ?? current?.isActive,
          })
        : undefined;

    const product = await prisma.product.update({
      where: { id },
      data: {
        ...(body.vendorId !== undefined ? { vendorId: body.vendorId } : {}),
        ...(body.name !== undefined ? { name: body.name.trim(), slug: await buildUniqueSlug(body.name, id) } : {}),
        ...(body.category !== undefined ? { category: body.category.trim() } : {}),
        ...(body.description !== undefined ? { description: body.description.trim() } : {}),
        ...(price !== undefined ? { price } : {}),
        ...(compareAtPrice !== undefined ? { compareAtPrice } : {}),
        ...(discountPct !== undefined ? { discountPct } : {}),
        ...(body.stock !== undefined ? { stock: nextStock } : {}),
        ...(body.sizes !== undefined ? { sizes: body.sizes.filter(Boolean) } : {}),
        ...(body.colors !== undefined ? { colors: body.colors.filter(Boolean) } : {}),
        ...(body.images !== undefined ? { images: body.images.filter(Boolean) } : {}),
        ...(body.isFeatured !== undefined ? { isFeatured: body.isFeatured } : {}),
        ...(body.isFestivalSale !== undefined ? { isFestivalSale: body.isFestivalSale } : {}),
        ...(body.isYearRoundSale !== undefined ? { isYearRoundSale: body.isYearRoundSale } : {}),
        ...(body.homepageSlot !== undefined ? { homepageSlot: body.homepageSlot.trim().toUpperCase() || "AUTO" } : {}),
        ...(body.homepagePriority !== undefined ? { homepagePriority: Number(body.homepagePriority || 0) } : {}),
        ...(status !== undefined ? { status, isActive: status === "ACTIVE" } : {}),
      },
    });

    if (
      current &&
      (current.stock <= 0 || current.status === "OUT_OF_STOCK" || !current.isActive) &&
      product.stock > 0 &&
      product.status === "ACTIVE" &&
      product.isActive
    ) {
      await notifyWishlistRestock(product).catch(() => undefined);
    }

    revalidateStorefrontCache();

    return NextResponse.json({ product });
  } catch (error) {
    console.error("Error updating admin product:", error);
    return NextResponse.json({ error: "Failed to update product" }, { status: 500 });
  }
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminSession();
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });
    }

    const { id } = await params;
    const result = await removeOrDiscontinueProduct(id, auth.session.user.id);

    if (!result) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    revalidateStorefrontCache();

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("Error deleting admin product:", error);
    return NextResponse.json({ error: "Failed to delete product" }, { status: 500 });
  }
}

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminSession();
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });
    }
    const { id } = await params;
    const current = await prisma.product.findUnique({ where: { id }, select: { id: true, name: true, archivedAt: true } });
    if (!current) return NextResponse.json({ error: "Product not found." }, { status: 404 });
    if (!current.archivedAt) return NextResponse.json({ error: "Product is not archived." }, { status: 409 });
    const [product] = await prisma.$transaction([
      prisma.product.update({ where: { id }, data: { archivedAt: null, status: "DRAFT", isActive: false } }),
      prisma.adminActionLog.create({
        data: {
          actorUserId: auth.session.user.id,
          action: "PRODUCT_RESTORED_FOR_REVIEW",
          entityType: "PRODUCT",
          entityId: id,
          details: { productName: current.name, status: "DRAFT" },
        },
      }),
    ]);
    revalidateStorefrontCache();
    return NextResponse.json({ success: true, product });
  } catch (error) {
    console.error("Error restoring product:", error);
    return NextResponse.json({ error: "Could not restore product." }, { status: 500 });
  }
}
