import { NextResponse } from "next/server";
import { Role, VendorAccessRequestStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/server-auth";
import { slugify } from "@/lib/slug";
import { revalidateStorefrontCache } from "@/lib/storefront-cache";
import { sendCustomerMobilePush } from "@/lib/mobile-push";

export const dynamic = "force-dynamic";

class ReviewConflict extends Error {}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminSession();
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });
    }

    const { id } = await params;
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const decision = body?.decision;
    if (decision !== "APPROVE" && decision !== "REJECT") {
      return NextResponse.json({ error: "Choose approve or reject." }, { status: 400 });
    }

    const internalNote = typeof body?.internalNote === "string" ? body.internalNote.trim() : "";
    const rejectionReason = typeof body?.rejectionReason === "string" ? body.rejectionReason.trim() : "";
    if (internalNote.length > 1000) return NextResponse.json({ error: "Internal note must be 1,000 characters or fewer." }, { status: 400 });
    if (decision === "REJECT" && (rejectionReason.length < 3 || rejectionReason.length > 500)) {
      return NextResponse.json({ error: "Enter a rejection reason between 3 and 500 characters." }, { status: 400 });
    }
    if (decision === "APPROVE" && rejectionReason) return NextResponse.json({ error: "A rejection reason is only accepted when rejecting." }, { status: 400 });

    const outcome = await prisma.$transaction(async (tx) => {
      const accessRequest = await tx.vendorAccessRequest.findUnique({
        where: { id },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
              vendorProfile: {
                select: { id: true, shopName: true, slug: true, isApproved: true, isSuspended: true, deletedAt: true },
              },
            },
          },
        },
      });
      if (!accessRequest) throw new ReviewConflict("Vendor access request not found.");
      if (accessRequest.status !== VendorAccessRequestStatus.PENDING) throw new ReviewConflict("This request has already been reviewed.");
      if (accessRequest.user.role !== Role.CUSTOMER && accessRequest.user.role !== Role.VENDOR) {
        throw new ReviewConflict("This account is not eligible for vendor access.");
      }

      const existingVendor = accessRequest.user.vendorProfile;

      let vendorId = existingVendor?.id ?? null;
      let resultingRole = accessRequest.user.role;
      let reusedExistingProfile = Boolean(existingVendor);

      if (decision === "APPROVE") {
        if (accessRequest.vendorId && existingVendor && accessRequest.vendorId !== existingVendor.id) {
          throw new ReviewConflict("The linked shop changed after the request was submitted. Refresh the request before approving it.");
        }
        if (accessRequest.vendorId && !existingVendor) {
          const previouslyLinkedVendor = await tx.vendor.findUnique({ where: { id: accessRequest.vendorId }, select: { userId: true } });
          if (previouslyLinkedVendor && previouslyLinkedVendor.userId !== accessRequest.userId) {
            throw new ReviewConflict("The requested shop is now linked to another account. No shop data was changed.");
          }
        }
        if (existingVendor?.isSuspended) throw new ReviewConflict("This vendor profile is suspended. Resolve that restriction before approving access.");
        if (existingVendor?.deletedAt) throw new ReviewConflict("This shop is archived. Restore it from vendor management before approving access.");
        if (existingVendor) {
          await tx.vendor.update({
            where: { id: existingVendor.id },
            data: { isApproved: true, verificationStatus: "VERIFIED" },
          });
          vendorId = existingVendor.id;
        } else {
          const baseSlug = slugify(accessRequest.shopName) || "shop";
          let slug = baseSlug;
          let suffix = 1;
          while (await tx.vendor.findUnique({ where: { slug }, select: { id: true } })) {
            suffix += 1;
            slug = `${baseSlug}-${suffix}`;
          }
          const settings = await tx.siteSettings.findFirst({ select: { commissionPct: true } });
          const vendor = await tx.vendor.create({
            data: {
              userId: accessRequest.userId,
              shopName: accessRequest.shopName,
              slug,
              description: accessRequest.description || "",
              category: accessRequest.category || "",
              phone: accessRequest.phone,
              address: accessRequest.address,
              district: accessRequest.district,
              isApproved: true,
              verificationStatus: "VERIFIED",
              ...(settings ? { commissionPct: settings.commissionPct } : {}),
            },
            select: { id: true },
          });
          vendorId = vendor.id;
          reusedExistingProfile = false;
        }

        await tx.user.update({ where: { id: accessRequest.userId }, data: { role: Role.VENDOR } });
        resultingRole = Role.VENDOR;
      } else if (accessRequest.user.role === Role.VENDOR && !existingVendor) {
        await tx.user.update({ where: { id: accessRequest.userId }, data: { role: Role.CUSTOMER } });
        resultingRole = Role.CUSTOMER;
      }

      const updated = await tx.vendorAccessRequest.updateMany({
        where: { id, status: VendorAccessRequestStatus.PENDING },
        data: {
          status: decision === "APPROVE" ? VendorAccessRequestStatus.APPROVED : VendorAccessRequestStatus.REJECTED,
          vendorId,
          internalNote: internalNote || null,
          rejectionReason: decision === "REJECT" ? rejectionReason : null,
          reviewedByUserId: auth.session.user.id,
          reviewedAt: new Date(),
        },
      });
      if (updated.count !== 1) throw new ReviewConflict("This request has already been reviewed.");

      await tx.adminActionLog.create({
        data: {
          actorUserId: auth.session.user.id,
          action: decision === "APPROVE" ? "VENDOR_ACCESS_APPROVED" : "VENDOR_ACCESS_REJECTED",
          entityType: "VENDOR_ACCESS_REQUEST",
          entityId: id,
          details: {
            applicantUserId: accessRequest.userId,
            shopName: accessRequest.shopName,
            vendorId,
            reusedExistingProfile,
            roleBefore: accessRequest.user.role,
            roleAfter: resultingRole,
            rejectionReason: decision === "REJECT" ? rejectionReason : null,
            internalNote: internalNote || null,
          },
        },
      });

      return { userId: accessRequest.userId, shopName: accessRequest.shopName, vendorId, decision, reusedExistingProfile };
    });

    const approved = outcome.decision === "APPROVE";
    const notification = {
      userId: outcome.userId,
      title: approved ? "Vendor access approved" : "Vendor access request declined",
      message: approved
        ? `Your Fit Bazar vendor access for ${outcome.shopName} is ready.`
        : `Your request for ${outcome.shopName} was declined. Reason: ${rejectionReason}`,
      type: "VENDOR",
      link: approved ? "/vendor/dashboard" : "/account/vendor-access",
    };
    await prisma.notification.create({ data: notification }).catch((error) => {
      console.error("Unable to save vendor access decision notification", error);
    });
    await sendCustomerMobilePush([outcome.userId], {
      title: notification.title,
      body: notification.message,
      link: notification.link,
      type: notification.type,
    }).catch((error) => console.error("Unable to send vendor access decision push", error));

    if (approved) revalidateStorefrontCache();
    return NextResponse.json({ success: true, ...outcome });
  } catch (error) {
    if (error instanceof ReviewConflict) return NextResponse.json({ error: error.message }, { status: 409 });
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "A shop or account uniqueness conflict prevented approval. Refresh the queue and review the existing vendor profile before retrying." }, { status: 409 });
    }
    console.error("Unable to review vendor access request", error);
    return NextResponse.json({ error: "Could not save the vendor access decision." }, { status: 500 });
  }
}
