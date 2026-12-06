import { NextResponse } from "next/server";
import { requireCustomerSession } from "@/lib/server-auth";
import { getCheckoutVendorBreakdown, mapCheckoutErrorToResponse, prepareCheckoutContext, type CheckoutPayload } from "@/lib/checkout-server";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const auth = await requireCustomerSession();
    if ("error" in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });
    }
    if (auth.session.user.role !== "CUSTOMER") {
      return NextResponse.json({ error: "A customer account is required." }, { status: 403 });
    }

    const body = (await request.json()) as Partial<CheckoutPayload>;
    const context = await prepareCheckoutContext(auth.session.user.id, {
      items: body.items || [],
      address: body.address as CheckoutPayload["address"],
      paymentMethod: "SHOP_QR",
      couponCode: body.couponCode,
      deliveryMethod: body.deliveryMethod || "standard",
    });

    return NextResponse.json({
      grandTotal: context.grandTotal,
      vendors: getCheckoutVendorBreakdown(context),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const mapped = mapCheckoutErrorToResponse(error);
    if (mapped.status < 500) return NextResponse.json({ error: mapped.message }, { status: mapped.status });
    logger.error("Unable to preview web shop QR checkout", error);
    return NextResponse.json({ error: "Could not prepare shop QR payment." }, { status: 500 });
  }
}
