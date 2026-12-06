import { NextResponse } from "next/server";
import { Role, VendorAccessRequestStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUserSession } from "@/lib/server-auth";
import { getBearerToken, loadMobileSession, MobileAuthError } from "@/lib/mobile-auth";
import { normalizeVendorAccessRequestInput } from "@/lib/vendor-access-request";

export const dynamic = "force-dynamic";

const vendorProfileSelect = {
  id: true,
  shopName: true,
  slug: true,
  isApproved: true,
  isSuspended: true,
  deletedAt: true,
  description: true,
  category: true,
  phone: true,
  address: true,
  district: true,
} as const;

async function requireApplicant(request: Request) {
  if (!request.headers.has("authorization")) return requireUserSession();
  const mobile = await loadMobileSession(getBearerToken(request.headers));
  if (mobile.app !== "CUSTOMER_APP" && mobile.app !== "VENDOR_APP") {
    throw new MobileAuthError("Customer or vendor account required.", 403);
  }
  return { session: { user: { id: mobile.user.id } } };
}

export async function GET(request: Request) {
  try {
    const auth = await requireApplicant(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });

    const user = await prisma.user.findUnique({
      where: { id: auth.session.user.id },
      select: {
        id: true,
        role: true,
        vendorProfile: { select: vendorProfileSelect },
        vendorAccessRequests: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { id: true, status: true, shopName: true, rejectionReason: true, createdAt: true, reviewedAt: true },
        },
      },
    });
    if (!user) return NextResponse.json({ error: "Account not found." }, { status: 404 });

    const latestRequest = user.vendorAccessRequests[0] || null;
    const profile = user.vendorProfile;
    const hasVendorAccess = user.role === Role.VENDOR && Boolean(profile?.isApproved && !profile.isSuspended && !profile.deletedAt);
    const status = hasVendorAccess ? VendorAccessRequestStatus.APPROVED : latestRequest?.status || "NOT_REQUESTED";
    const roleCanRequest = user.role === Role.CUSTOMER || user.role === Role.VENDOR && (
      !profile || !profile.isApproved && !profile.isSuspended && !profile.deletedAt
    );
    const canRequest = roleCanRequest
      && status !== VendorAccessRequestStatus.PENDING
      && status !== VendorAccessRequestStatus.APPROVED;

    return NextResponse.json({
      role: user.role,
      status,
      hasVendorAccess,
      canRequest,
      existingShop: profile ? {
        id: profile.id,
        shopName: profile.shopName,
        isApproved: profile.isApproved,
        isSuspended: profile.isSuspended,
        isArchived: Boolean(profile.deletedAt),
      } : null,
      request: latestRequest,
      suggestedDetails: profile ? {
        shopName: profile.shopName,
        description: profile.description,
        category: profile.category,
        phone: profile.phone,
        address: profile.address,
        district: profile.district,
      } : null,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof MobileAuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Unable to load vendor access request", error);
    return NextResponse.json({ error: "Could not load vendor access status." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireApplicant(request);
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });

    const user = await prisma.user.findUnique({
      where: { id: auth.session.user.id },
      select: { id: true, role: true, name: true, email: true, vendorProfile: { select: vendorProfileSelect } },
    });
    if (!user) return NextResponse.json({ error: "Account not found." }, { status: 404 });
    const profile = user.vendorProfile;
    const roleCanRequest = user.role === Role.CUSTOMER || user.role === Role.VENDOR && (
      !profile || !profile.isApproved && !profile.isSuspended && !profile.deletedAt
    );
    if (!roleCanRequest) {
      return NextResponse.json({ error: "This account already has vendor access or cannot request vendor access." }, { status: 409 });
    }

    const input = normalizeVendorAccessRequestInput(await request.json().catch(() => null));
    if (!input) {
      return NextResponse.json({ error: "Enter a shop name and keep the business details within the stated limits." }, { status: 400 });
    }

    const vendorRequest = await prisma.$transaction(async (tx) => {
      const created = await tx.vendorAccessRequest.create({
        data: {
          userId: user.id,
          ...(profile ? { vendorId: profile.id } : {}),
          shopName: profile?.shopName || input.shopName,
          description: profile ? profile.description : input.description || null,
          category: profile ? profile.category : input.category || null,
          phone: profile ? profile.phone : input.phone || null,
          address: profile ? profile.address : input.address || null,
          district: profile ? profile.district : input.district || null,
        },
        select: { id: true, status: true, shopName: true, createdAt: true },
      });

      if (user.role === Role.VENDOR) {
        await tx.user.update({ where: { id: user.id }, data: { role: Role.CUSTOMER } });
        await tx.adminActionLog.create({
          data: {
            actorUserId: user.id,
            action: "VENDOR_ACCESS_ROLE_NORMALIZED",
            entityType: "USER",
            entityId: user.id,
            details: { roleBefore: Role.VENDOR, roleAfter: Role.CUSTOMER, requestId: created.id, vendorId: profile?.id ?? null },
          },
        });
      }
      return created;
    });

    const admins = await prisma.user.findMany({ where: { role: Role.ADMIN, isBanned: false }, select: { id: true } });
    if (admins.length) {
      await prisma.notification.createMany({
        data: admins.map((admin) => ({
          userId: admin.id,
          title: "Vendor access request received",
          message: `${user.name || user.email} requested access for ${vendorRequest.shopName}.`,
          type: "VENDOR",
          link: "/admin#vendor-access-requests",
        })),
      }).catch(() => undefined);
    }

    return NextResponse.json({ request: vendorRequest, status: vendorRequest.status }, { status: 201 });
  } catch (error) {
    if (error instanceof MobileAuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "A vendor access request is already awaiting review." }, { status: 409 });
    }
    console.error("Unable to submit vendor access request", error);
    return NextResponse.json({ error: "Could not submit your vendor access request." }, { status: 500 });
  }
}
