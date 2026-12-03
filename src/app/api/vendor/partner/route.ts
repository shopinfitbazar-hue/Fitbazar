import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireVendorSession } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const auth = await requireVendorSession({ allowPending: true });
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });
    }

    const vendor = await prisma.vendor.findUnique({
      where: { id: auth.vendor.id },
      select: {
        id: true,
        shopName: true,
        isApproved: true,
        isSuspended: true,
        isPartnered: true,
        partnerStatus: true,
        partnerPlan: true,
        partnerRequestedAt: true,
        partnerStartedAt: true,
        partnerExpiresAt: true,
        partnerRenewedAt: true,
        partnerPaymentDue: true,
        partnerPaymentNote: true,
      },
    });

    return NextResponse.json({ vendor });
  } catch (error) {
    console.error("Error fetching partner status:", error);
    return NextResponse.json({ error: "Failed to fetch partner status" }, { status: 500 });
  }
}

export async function POST() {
  return NextResponse.json({ error: "Paid partner enrolment is paused. Shops are free during launch." }, { status: 409 });
}
