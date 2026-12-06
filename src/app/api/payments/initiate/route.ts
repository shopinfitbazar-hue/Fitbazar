import { NextResponse } from "next/server";
import { createOrdersFromCheckoutPayload, mapCheckoutErrorToResponse, prepareCheckoutContext, type CheckoutPayload } from "@/lib/checkout-server";
import { IdempotencyError, readIdempotencyKey, runIdempotent } from "@/lib/idempotency";
import { isSupportedPaymentMethod } from "@/lib/payment-types";
import { buildCheckoutId, clearExpiredPaymentAttempts, createPaymentAttempt, initiateConnectIpsPayment, initiateEsewaPayment, initiateFonepayPayment, initiateKhaltiPayment } from "@/lib/payment-server";
import { isDeliveryMethod } from "@/lib/shipping";
import { requireCustomerSession } from "@/lib/server-auth";
import { requireMobileCustomer } from "@/lib/mobile-api-auth";
import { getBearerToken, MobileAuthError } from "@/lib/mobile-auth";
import { createPaymentFormLaunchUrl } from "@/lib/payment-form-launch";
import { logger } from "@/lib/logger";
import { normalizeShopQrPaymentReferences } from "@/lib/shop-payment";

export const dynamic = "force-dynamic";

function authStatus(error: string) {
  return error === "Unauthorized" ? 401 : 403;
}

export async function POST(req: Request) {
  try {
    const isMobileRequest = Boolean(getBearerToken(req.headers));
    const mobileAuth = isMobileRequest ? await requireMobileCustomer(req) : null;
    const webAuth = isMobileRequest ? null : await requireCustomerSession();

    if (webAuth && "error" in webAuth) {
      return NextResponse.json({ error: webAuth.error }, { status: authStatus(webAuth.error) });
    }

    const customerId = mobileAuth?.user.id || (webAuth && "session" in webAuth ? webAuth.session.user.id : null);
    if (!customerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = (await req.json()) as Partial<CheckoutPayload> & { idempotencyKey?: string; paymentReferences?: unknown };
    const paymentMethod = typeof body.paymentMethod === "string" ? body.paymentMethod.toUpperCase() : "";
    const idempotencyKey = readIdempotencyKey(req, body);
    const requestPayload = { ...body };
    delete requestPayload.idempotencyKey;

    if (!isSupportedPaymentMethod(paymentMethod)) {
      return NextResponse.json({ error: "Unsupported payment method." }, { status: 400 });
    }
    if (!isDeliveryMethod(body.deliveryMethod || "")) {
      return NextResponse.json({ error: "Unsupported delivery method." }, { status: 400 });
    }

    const result = await runIdempotent<Record<string, unknown>>({
      userId: customerId,
      scope: `payments:initiate:${paymentMethod}`,
      key: idempotencyKey,
      requestPayload,
      handler: async () => {
        await clearExpiredPaymentAttempts().catch(() => undefined);

        const context = await prepareCheckoutContext(customerId, {
          items: body.items || [],
          address: body.address as CheckoutPayload["address"],
          paymentMethod,
          couponCode: body.couponCode,
          deliveryMethod: body.deliveryMethod as "standard" | "express" | "pickup",
        });

        if (paymentMethod === "COD") {
          const orders = await createOrdersFromCheckoutPayload({ context });
          return {
            payload: {
              success: true,
              paymentMethod,
              mode: "completed",
              orders,
              redirectUrl: `/order-confirmation?order=${encodeURIComponent(orders[0]?.orderNumber || "FB-ORDER")}`,
            } satisfies Record<string, unknown>,
          };
        }

        if (paymentMethod === "SHOP_QR") {
          const paymentReferences = normalizeShopQrPaymentReferences(body.paymentReferences, context.items.map((item) => item.vendorId));
          if (!paymentReferences) {
            const error = new Error("Add a valid bank or wallet reference for every shop before placing the order.");
            error.name = "SHOP_QR_REFERENCE_REQUIRED";
            throw error;
          }
          const orders = await createOrdersFromCheckoutPayload({ context, paymentReferences });
          return {
            payload: {
              success: true,
              paymentMethod,
              mode: "completed",
              orders,
              redirectUrl: `/order-confirmation?order=${encodeURIComponent(orders[0]?.orderNumber || "FB-ORDER")}`,
            } satisfies Record<string, unknown>,
          };
        }

        const checkoutId = buildCheckoutId();
        const attempt = await createPaymentAttempt({
          checkoutId,
          customerId,
          amount: context.grandTotal,
          paymentMethod,
          payload: {
            checkoutId,
            customerId,
            items: context.items.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              size: item.size,
              color: item.color,
            })),
            address: context.address,
            paymentMethod,
            couponCode: context.coupon?.code,
            deliveryMethod: context.deliveryMethod,
            createdAt: new Date().toISOString(),
          },
        });

        if (paymentMethod === "KHALTI" || paymentMethod === "LOCAL_CARD") {
          const payment = await initiateKhaltiPayment({
            paymentMethod,
            checkoutId,
            paymentToken: attempt.token,
            context,
          });

          return {
            payload: {
              success: true,
              paymentMethod,
              mode: "redirect",
              redirectUrl: payment.redirectUrl,
              reference: payment.reference,
            } satisfies Record<string, unknown>,
          };
        }

        if (paymentMethod === "ESEWA") {
          const payment = await initiateEsewaPayment({
            checkoutId,
            paymentToken: attempt.token,
            context,
          });

          return {
            payload: {
              success: true,
              paymentMethod,
              mode: "form_post",
              formAction: payment.formAction,
              formFields: payment.fields,
              launchUrl: isMobileRequest ? createPaymentFormLaunchUrl(payment.formAction, payment.fields) : undefined,
              reference: payment.reference,
            } satisfies Record<string, unknown>,
          };
        }

        const payment =
          paymentMethod === "CONNECTIPS"
            ? await initiateConnectIpsPayment({
                checkoutId,
                paymentToken: attempt.token,
                context,
              })
            : await initiateFonepayPayment({
                checkoutId,
                paymentToken: attempt.token,
                context,
              });

        return {
          payload: {
            success: true,
            paymentMethod,
            mode: "redirect",
            redirectUrl: payment.redirectUrl,
            reference: payment.reference,
          } satisfies Record<string, unknown>,
        };
      },
    });

    return NextResponse.json(result.payload, {
      status: result.status,
      headers: result.replayed ? { "Idempotency-Replayed": "true" } : undefined,
    });
  } catch (error) {
    logger.error("Error initiating payment", error);
    if (error instanceof MobileAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (error instanceof IdempotencyError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const mapped = mapCheckoutErrorToResponse(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
