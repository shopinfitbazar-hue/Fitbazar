import { NextResponse } from "next/server";
import { shopWhatsAppUrl, vendorTikTokUrl } from "@fitbazar/shared-utils";
import { expireExpiredPartnerships } from "@/lib/partner-program";
import { prisma } from "@/lib/prisma";
import { requireVendorRequest } from "@/lib/server-auth";
import { isVendorPaymentQrUrl } from "@/lib/shop-payment";
import { revalidateStorefrontCache } from "@/lib/storefront-cache";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireVendorRequest(request, { allowPending: true });
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });
    }

    await expireExpiredPartnerships();

    const { vendor, session } = auth;
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        name: true,
        email: true,
        phone: true,
      },
    });

    const fullVendor = await prisma.vendor.findUnique({
      where: { id: vendor.id },
      select: {
        id: true,
        shopName: true,
        slug: true,
        logo: true,
        banner: true,
        whatsapp: true,
        instagram: true,
        tiktok: true,
        description: true,
        category: true,
        phone: true,
        panNumber: true,
        bankAccount: true,
        paymentQr: true,
        isApproved: true,
        isSuspended: true,
        isPartnered: true,
        partnerStatus: true,
        partnerPlan: true,
        partnerExpiresAt: true,
        commissionPct: true,
      },
    });

    return NextResponse.json({
      vendor: fullVendor,
      owner: user,
    });
  } catch (error) {
    console.error("Error fetching vendor settings:", error);
    return NextResponse.json({ error: "Failed to fetch vendor settings" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const auth = await requireVendorRequest(request, { allowPending: true });
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });
    }

    const { vendor, session } = auth;
    const body = (await request.json()) as {
      ownerName?: string;
      ownerPhone?: string;
      shopName?: string;
      description?: string;
      category?: string;
      logo?: string;
      banner?: string;
      whatsapp?: string;
      tiktok?: string;
      instagram?: string;
      phone?: string;
      panNumber?: string;
      bankAccount?: string;
      paymentQr?: string;
    };

    if (body.paymentQr !== undefined && body.paymentQr !== "" && !isVendorPaymentQrUrl(body.paymentQr)) {
      return NextResponse.json({ error: "Upload a valid payment QR image first." }, { status: 400 });
    }

    const social: Partial<Record<"whatsapp" | "instagram" | "tiktok", string | null>> = {};
    for (const field of ["whatsapp", "instagram", "tiktok"] as const) {
      const value = body[field];
      if (value === undefined) continue;
      if (typeof value !== "string") return NextResponse.json({ error: "Invalid social contact." }, { status: 400 });
      if (!value.trim()) { social[field] = null; continue; }
      const tiktokProfile = field === "tiktok" ? vendorTikTokUrl(value) : null;
      const normalized = field === "whatsapp" ? shopWhatsAppUrl(value)?.split("/").pop()
        : field === "tiktok" ? tiktokProfile && new URL(tiktokProfile).pathname.match(/^\/@([a-zA-Z0-9._]{1,24})\/?$/)?.[1]
        : value.trim().replace(/^@/, "");
      const pattern = field === "whatsapp" ? /^[1-9]\d{7,14}$/ : /^[a-zA-Z0-9._]{1,24}$/;
      if (!normalized || !pattern.test(normalized)) return NextResponse.json({ error: "Check your " + field + " contact." }, { status: 400 });
      social[field] = normalized || null;
    }
    const shopName = body.shopName?.trim();
    if (!shopName) {
      return NextResponse.json({ error: "Shop name is required." }, { status: 400 });
    }

    const priorPaymentQr = body.paymentQr !== undefined
      ? await prisma.vendor.findUnique({ where: { id: vendor.id }, select: { paymentQr: true } })
      : null;
    const [updatedUser, updatedVendor] = await prisma.$transaction(async (tx) => {
      const updatedUser = await tx.user.update({
        where: { id: session.user.id },
        data: {
          ...(body.ownerName !== undefined ? { name: body.ownerName.trim() } : {}),
          ...(body.ownerPhone !== undefined ? { phone: body.ownerPhone.trim() } : {}),
        },
      });
      const updatedVendor = await tx.vendor.update({
        where: { id: vendor.id },
        data: {
          shopName,
          ...social,
          description: body.description?.trim() || "",
          category: body.category?.trim() || "",
          logo: body.logo?.trim() || null,
          banner: body.banner?.trim() || null,
          phone: body.phone?.trim() || null,
          panNumber: body.panNumber?.trim() || null,
          bankAccount: body.bankAccount?.trim() || null,
          ...(body.paymentQr !== undefined ? { paymentQr: body.paymentQr.trim() || null } : {}),
        },
      });
      if (body.paymentQr !== undefined && (body.paymentQr.trim() || null) !== (priorPaymentQr?.paymentQr || null)) {
        await tx.adminActionLog.create({
          data: {
            actorUserId: session.user.id,
            action: "VENDOR_PAYMENT_QR_CHANGED",
            entityType: "VENDOR",
            entityId: vendor.id,
            details: { shopName: updatedVendor.shopName, removed: !body.paymentQr.trim(), actorRole: "VENDOR" },
          },
        });
      }
      return [updatedUser, updatedVendor] as const;
    });

    revalidateStorefrontCache();

    return NextResponse.json({
      vendor: updatedVendor,
      owner: {
        name: updatedUser.name,
        email: updatedUser.email,
        phone: updatedUser.phone,
      },
    });
  } catch (error) {
    console.error("Error updating vendor settings:", error);
    return NextResponse.json({ error: "Failed to update vendor settings" }, { status: 500 });
  }
}
