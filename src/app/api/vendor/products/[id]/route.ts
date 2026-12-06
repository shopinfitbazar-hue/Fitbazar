import { NextResponse } from "next/server";
import { buildAbsoluteAppUrl } from "@/lib/app-url";
import { renderVendorUpdateEmail } from "@/lib/email-templates";
import { hasConfiguredMailTransport, sendMail } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";
import { removeOrDiscontinueProduct } from "@/lib/product-deletion";
import { requireVendorRequest } from "@/lib/server-auth";
import { slugify } from "@/lib/slug";
import { revalidateStorefrontCache } from "@/lib/storefront-cache";
import { normalizeTikTokUrl } from "@/lib/tiktok-url";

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

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireVendorRequest(request);
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });
    }

    const { vendor } = auth;
    const { id } = await params;
    const body = (await request.json()) as {
      name?: string;
      description?: string;
      tiktokUrl?: string | null;
      category?: string;
      price?: number;
      compareAtPrice?: number;
      stock?: number;
      sizes?: string[];
      colors?: string[];
      tags?: string[];
      images?: string[];
      isFestivalSale?: boolean;
      isYearRoundSale?: boolean;
      isActive?: boolean;
      status?: string;
    };

    const existing = await prisma.product.findFirst({
      where: { id, vendorId: vendor.id },
      select: { id: true, status: true, isActive: true, archivedAt: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    if (existing.archivedAt) return NextResponse.json({ error: "Archived products must be restored by an admin before editing." }, { status: 409 });

    if (body.name !== undefined && (typeof body.name !== "string" || !body.name.trim())) {
      return NextResponse.json({ error: "Product name is required." }, { status: 400 });
    }

    if (body.description !== undefined && (typeof body.description !== "string" || !body.description.trim())) {
      return NextResponse.json({ error: "A vendor-written product description is required." }, { status: 400 });
    }

    const tiktokUrl = normalizeTikTokUrl(body.tiktokUrl);
    if (body.tiktokUrl !== undefined && tiktokUrl === undefined) {
      return NextResponse.json({ error: "Enter a valid HTTPS TikTok product URL." }, { status: 400 });
    }

    if (body.images !== undefined && (!Array.isArray(body.images) || !body.images.length || body.images.some((image) => typeof image !== "string" || !image.startsWith("https://")))) {
      return NextResponse.json({ error: "At least one product image is required." }, { status: 400 });
    }

    const price = body.price !== undefined ? Number(body.price) : undefined;
    if (price !== undefined && (!Number.isFinite(price) || price <= 0)) {
      return NextResponse.json({ error: "Enter a valid price above zero." }, { status: 400 });
    }
    const nextStock = body.stock !== undefined ? Number(body.stock) : undefined;
    if (nextStock !== undefined && (!Number.isSafeInteger(nextStock) || nextStock < 0)) {
      return NextResponse.json({ error: "Stock must be a whole number of zero or more." }, { status: 400 });
    }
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

    const slug = body.name !== undefined ? await buildUniqueSlug(body.name, id) : undefined;
    const product = await prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
      where: { id, vendorId: vendor.id, archivedAt: null },
      data: {
        ...(body.name !== undefined ? { name: body.name.trim(), slug } : {}),
        ...(body.description !== undefined ? { description: body.description.trim() } : {}),
        ...(body.tiktokUrl !== undefined ? { tiktokUrl: tiktokUrl ?? null } : {}),
        ...(body.category !== undefined ? { category: body.category.trim() } : {}),
        ...(price !== undefined ? { price } : {}),
        ...(compareAtPrice !== undefined ? { compareAtPrice } : {}),
        ...(discountPct !== undefined ? { discountPct } : {}),
        ...(body.stock !== undefined ? { stock: nextStock } : {}),
        ...(body.sizes !== undefined ? { sizes: Array.isArray(body.sizes) ? body.sizes.filter((value): value is string => typeof value === "string" && Boolean(value.trim())) : [] } : {}),
        ...(body.colors !== undefined ? { colors: Array.isArray(body.colors) ? body.colors.filter((value): value is string => typeof value === "string" && Boolean(value.trim())) : [] } : {}),
        ...(body.tags !== undefined ? { tags: Array.isArray(body.tags) ? body.tags.filter((value): value is string => typeof value === "string" && Boolean(value.trim())) : [] } : {}),
        ...(body.images !== undefined ? { images: body.images.filter((value): value is string => typeof value === "string" && Boolean(value.trim())) } : {}),
        ...(body.isFestivalSale !== undefined ? { isFestivalSale: body.isFestivalSale } : {}),
        ...(body.isYearRoundSale !== undefined ? { isYearRoundSale: body.isYearRoundSale } : {}),
        status: "DRAFT",
        isActive: false,
      },
      });
      await tx.adminActionLog.create({ data: {
        actorUserId: auth.session.user.id,
        action: "VENDOR_PRODUCT_UPDATE_SUBMITTED",
        entityType: "PRODUCT",
        entityId: updated.id,
        details: { vendorId: vendor.id, previousStatus: existing.status, status: updated.status },
      } });
      return updated;
    });

    if (existing.status === "ACTIVE" || existing.isActive) {
      revalidateStorefrontCache();
    }

    const admins = await prisma.user.findMany({
      where: { role: "ADMIN" },
      select: { id: true, email: true },
    });

    if (admins.length) {
      await prisma.notification.createMany({
        data: admins.map((admin) => ({
          userId: admin.id,
          title: "Product update awaiting approval",
          message: `${vendor.shopName} updated ${product.name}. Review it before it goes live.`,
          type: "PRODUCT",
          link: "/admin#products",
        })),
      }).catch(() => undefined);
    }

    if (hasConfiguredMailTransport()) {
      await sendMail({
        to: admins.map((admin) => admin.email),
        from: process.env.VENDOR_SUPPORT_EMAIL_FROM || "vendorSupport@fitbazar.com",
        subject: `Product update awaiting approval: ${product.name}`,
        text: `${vendor.shopName} updated ${product.name}. Review it before it goes live.`,
        html: renderVendorUpdateEmail(
          "Admin",
          "Product update awaiting approval",
          `${vendor.shopName} updated ${product.name}. Review it before it goes live.`,
          buildAbsoluteAppUrl("/admin#products"),
        ),
      }).catch(() => undefined);
    }

    return NextResponse.json({ product });
  } catch (error) {
    console.error("Error updating vendor product:", error);
    return NextResponse.json({ error: "Failed to update product" }, { status: 500 });
  }
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireVendorRequest(_);
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });
    }

    const { vendor } = auth;
    const { id } = await params;

    const existing = await prisma.product.findFirst({
      where: { id, vendorId: vendor.id },
      select: { id: true, status: true, isActive: true, archivedAt: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }
    if (existing.archivedAt) return NextResponse.json({ error: "This product is already archived." }, { status: 409 });

    const result = await removeOrDiscontinueProduct(id, auth.session.user.id, "VENDOR");

    if (!result) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    if (existing.status === "ACTIVE" || existing.isActive) {
      revalidateStorefrontCache();
    }

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("Error deleting vendor product:", error);
    return NextResponse.json({ error: "Failed to delete product" }, { status: 500 });
  }
}
