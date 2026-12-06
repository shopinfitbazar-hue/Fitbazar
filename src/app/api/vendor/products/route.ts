import { NextResponse } from "next/server";
import { buildAbsoluteAppUrl } from "@/lib/app-url";
import { renderVendorUpdateEmail } from "@/lib/email-templates";
import { hasConfiguredMailTransport, sendMail } from "@/lib/mailer";
import { buildPaginationMeta, getPagination } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";
import { requireVendorRequest } from "@/lib/server-auth";
import { slugify } from "@/lib/slug";
import { normalizeTikTokUrl } from "@/lib/tiktok-url";

export const dynamic = "force-dynamic";

async function buildUniqueSlug(name: string, excludeId?: string) {
  const base = slugify(name);
  let slug = base;
  let counter = 1;

  while (true) {
    const existing = await prisma.product.findFirst({
      where: {
        slug,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });

    if (!existing) return slug;
    counter += 1;
    slug = `${base}-${counter}`;
  }
}

export async function GET(request: Request) {
  try {
    const auth = await requireVendorRequest(request);
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });
    }

    const { vendor } = auth;
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim().slice(0, 120);
    const archived = searchParams.get("archived") === "true";
    const { page, pageSize, skip, take } = getPagination(searchParams, {
      defaultPageSize: 25,
      maxPageSize: 100,
    });
    const where = {
      vendorId: vendor.id,
      archivedAt: archived ? { not: null } : null,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" as const } },
              { category: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      prisma.product.count({ where }),
    ]);

    return NextResponse.json({
      products,
      vendor,
      pagination: buildPaginationMeta(total, page, pageSize),
    });
  } catch (error) {
    console.error("Error fetching vendor products:", error);
    return NextResponse.json({ error: "Failed to fetch vendor products" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireVendorRequest(request);
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });
    }

    const { vendor } = auth;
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

    if (typeof body.name !== "string" || !body.name.trim() || typeof body.category !== "string" || !body.category.trim() || body.price === undefined) {
      return NextResponse.json({ error: "Missing required product fields" }, { status: 400 });
    }

    const price = Number(body.price);
    const stock = Number(body.stock ?? 0);
    if (!Number.isFinite(price) || price <= 0 || !Number.isSafeInteger(stock) || stock < 0) {
      return NextResponse.json({ error: "Enter a valid price and whole-number stock quantity." }, { status: 400 });
    }

    if (!body.description?.trim()) {
      return NextResponse.json({ error: "A vendor-written product description is required." }, { status: 400 });
    }

    const tiktokUrl = normalizeTikTokUrl(body.tiktokUrl);
    if (body.tiktokUrl !== undefined && tiktokUrl === undefined) {
      return NextResponse.json({ error: "Enter a valid HTTPS TikTok product URL." }, { status: 400 });
    }

    if (!Array.isArray(body.images) || !body.images.length || body.images.some((image) => typeof image !== "string" || !image.startsWith("https://"))) {
      return NextResponse.json({ error: "At least one product image is required." }, { status: 400 });
    }

    const compareAtPriceValue = Number(body.compareAtPrice);
    const compareAtPrice = Number.isFinite(compareAtPriceValue) && compareAtPriceValue > price ? compareAtPriceValue : null;
    const discountPct = compareAtPrice ? Math.round(((compareAtPrice - body.price) / compareAtPrice) * 100) : 0;
    const { name, category, images } = body;
    const slug = await buildUniqueSlug(name);
    const product = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
      data: {
        vendorId: vendor.id,
        name: name.trim(),
        slug,
        description: body.description?.trim() || "",
        tiktokUrl: tiktokUrl ?? null,
        category: category.trim(),
        price,
        compareAtPrice,
        discountPct,
        stock,
        sizes: Array.isArray(body.sizes) ? body.sizes.filter((value): value is string => typeof value === "string" && Boolean(value.trim())) : [],
        colors: Array.isArray(body.colors) ? body.colors.filter((value): value is string => typeof value === "string" && Boolean(value.trim())) : [],
        tags: Array.isArray(body.tags) ? body.tags.filter((value): value is string => typeof value === "string" && Boolean(value.trim())) : [],
        images: images.filter((value): value is string => typeof value === "string" && Boolean(value.trim())),
        isFestivalSale: Boolean(body.isFestivalSale),
        isYearRoundSale: Boolean(body.isYearRoundSale),
        isActive: false,
        status: "DRAFT",
      },
      });
      await tx.adminActionLog.create({ data: {
        actorUserId: auth.session.user.id,
        action: "VENDOR_PRODUCT_SUBMITTED",
        entityType: "PRODUCT",
        entityId: created.id,
        details: { vendorId: vendor.id, status: created.status },
      } });
      return created;
    });

    const admins = await prisma.user.findMany({
      where: { role: "ADMIN" },
      select: { id: true, email: true },
    });

    if (admins.length) {
      await prisma.notification.createMany({
        data: admins.map((admin) => ({
          userId: admin.id,
          title: "Product awaiting approval",
          message: `${vendor.shopName} submitted ${product.name} for review.`,
          type: "PRODUCT",
          link: "/admin#products",
        })),
      }).catch(() => undefined);
    }

    if (hasConfiguredMailTransport()) {
      await sendMail({
        to: admins.map((admin) => admin.email),
        from: process.env.VENDOR_SUPPORT_EMAIL_FROM || "vendorSupport@fitbazar.com",
        subject: `Product awaiting approval: ${product.name}`,
        text: `${vendor.shopName} submitted ${product.name} for review.`,
        html: renderVendorUpdateEmail(
          "Admin",
          "Product awaiting approval",
          `${vendor.shopName} submitted ${product.name} for review.`,
          buildAbsoluteAppUrl("/admin#products"),
        ),
      }).catch(() => undefined);
    }

    return NextResponse.json({ product }, { status: 201 });
  } catch (error) {
    console.error("Error creating vendor product:", error);
    return NextResponse.json({ error: "Failed to create product" }, { status: 500 });
  }
}
