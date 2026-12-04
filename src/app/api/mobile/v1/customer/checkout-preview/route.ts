import { NextResponse } from "next/server";
import { getCheckoutVendorBreakdown, mapCheckoutErrorToResponse, prepareCheckoutContext, type CheckoutPayload } from "@/lib/checkout-server";
import { requireMobileCustomer } from "@/lib/mobile-api-auth";
import { MobileAuthError } from "@/lib/mobile-auth";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const auth = await requireMobileCustomer(request);
    const body = (await request.json()) as Partial<CheckoutPayload>;
    const context = await prepareCheckoutContext(auth.user.id, {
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
    if (error instanceof MobileAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const mapped = mapCheckoutErrorToResponse(error);
    if (mapped.status < 500) return NextResponse.json({ error: mapped.message }, { status: mapped.status });
    logger.error("Unable to preview shop QR checkout", error);
    return NextResponse.json({ error: "Could not prepare shop QR payment." }, { status: 500 });
  }
}
