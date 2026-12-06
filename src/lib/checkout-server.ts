import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { buildVendorOrderBreakdown, calculateOrderAmounts, groupItemsByVendor, roundCurrency, type CanonicalOrderItem } from "@/lib/order-routing";
import { isSupportedPaymentMethod, type SupportedPaymentMethod } from "@/lib/payment-types";
import { getShippingAmount, isDeliveryMethod, type DeliveryMethod } from "@/lib/shipping";
import { publicProductVendorFilter, publicProductVisibilityFilter } from "@/lib/public-storefront";
import { ProductStatus } from "@prisma/client";
import { buildAbsoluteAppUrl } from "@/lib/app-url";
import { renderOrderPlacedEmail, renderVendorOrderEmail } from "@/lib/email-templates";
import { hasConfiguredMailTransport, sendMail } from "@/lib/mailer";
import { resolvePincode } from "@/lib/pincode";
import { getPublicVendorName } from "@/lib/public-vendor-identity";
import { revalidateStorefrontCache } from "@/lib/storefront-cache";
import { logger } from "@/lib/logger";
import { sendCustomerMobilePush } from "@/lib/mobile-push";
import { getQrImageUrl } from "@/lib/media";

export type CheckoutItemInput = {
  productId: string;
  quantity: number;
  size?: string;
  color?: string;
};

export type CheckoutAddressInput = {
  label?: string;
  name: string;
  phone: string;
  line1: string;
  additionalDetails?: string;
  deliveryInstructions?: string;
  zone: string;
  district: string;
  pincode: string;
  latitude?: number | null;
  longitude?: number | null;
  email?: string;
};

export type CheckoutPayload = {
  items: CheckoutItemInput[];
  address: CheckoutAddressInput;
  paymentMethod: SupportedPaymentMethod;
  couponCode?: string;
  deliveryMethod: DeliveryMethod;
};

type CouponRecord = {
  id: string;
  code: string;
  discountPct: number;
  usedCount: number;
  maxUses: number;
};

type ProductRecord = {
  id: string;
  name: string;
  vendorId: string;
  price: number;
  stock: number;
  sizes: string[];
  colors: string[];
  vendor: {
    userId: string;
    user: {
      email: string;
    };
    shopName: string;
    commissionPct: number;
    isPartnered: boolean;
    paymentQr: string | null;
  };
};

export type PreparedCheckoutContext = {
  customerId: string;
  customerEmail: string;
  items: Array<CanonicalOrderItem & { vendorUserId: string }>;
  address: CheckoutAddressInput;
  paymentMethod: SupportedPaymentMethod;
  deliveryMethod: DeliveryMethod;
  coupon: CouponRecord | null;
  subtotal: number;
  couponDiscountTotal: number;
  shippingAmount: number;
  grandTotal: number;
  products: ProductRecord[];
  productMap: Map<string, ProductRecord>;
};

export type CheckoutVendorBreakdown = {
  vendorId: string;
  vendorName: string;
  paymentQr: string | null;
  itemSubtotal: number;
  couponDiscount: number;
  shippingAmount: number;
  totalAmount: number;
};

type OrderForEmail = {
  orderNumber: string;
  vendorId: string;
  createdAt: Date;
  paymentMethod: string;
  totalAmount: number;
  deliveryAddress: unknown;
  items: Array<{
    productId: string;
    quantity: number;
    size?: string | null;
    color?: string | null;
    price: number;
  }>;
};

export function buildOrderNumber() {
  return `FB-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

function buildCheckoutError(code: string, message: string) {
  const error = new Error(message);
  error.name = code;
  return error;
}

function normalizeCoupon(record: {
  id: string;
  code: string;
  discountPct: number;
  usedCount: number;
  maxUses: number;
  isActive: boolean;
  expiresAt: Date | null;
} | null): CouponRecord | null {
  if (
    !record ||
    !record.isActive ||
    record.usedCount >= record.maxUses ||
    (record.expiresAt && record.expiresAt <= new Date())
  ) {
    return null;
  }

  return {
    id: record.id,
    code: record.code,
    discountPct: record.discountPct,
    usedCount: record.usedCount,
    maxUses: record.maxUses,
  };
}

export async function prepareCheckoutContext(customerId: string, payload: CheckoutPayload): Promise<PreparedCheckoutContext> {
  const customer = await prisma.user.findUnique({
    where: { id: customerId },
    select: {
      email: true,
      role: true,
      isBanned: true,
    },
  });

  if (!customer || customer.role !== "CUSTOMER") {
    throw buildCheckoutError("CUSTOMER_ONLY", "Vendor and admin accounts cannot place customer orders. Please use a customer account to shop.");
  }

  if (customer.isBanned) {
    throw buildCheckoutError("ACCOUNT_SUSPENDED", "Your account has been suspended and cannot place orders.");
  }

  if (!payload.items?.length) {
    throw buildCheckoutError("MISSING_ITEMS", "Your cart is empty.");
  }

  const rawAddress = payload.address as unknown as Record<string, unknown> | null;
  if (!rawAddress || typeof rawAddress !== "object") {
    throw buildCheckoutError("MISSING_ADDRESS", "Delivery address is incomplete.");
  }
  const requiredAddressFields = ["name", "phone", "line1", "zone", "district", "pincode"] as const;
  const addressLimits: Record<(typeof requiredAddressFields)[number], number> = { name: 120, phone: 30, line1: 240, zone: 80, district: 80, pincode: 12 };
  const normalizedRequired: Partial<Record<(typeof requiredAddressFields)[number], string>> = {};
  for (const field of requiredAddressFields) {
    const value = rawAddress[field];
    if (typeof value !== "string" || !value.trim() || value.trim().length > addressLimits[field]) {
      throw buildCheckoutError("MISSING_ADDRESS", "Delivery address is incomplete or invalid.");
    }
    normalizedRequired[field] = value.trim();
  }
  const latitude = rawAddress.latitude === undefined || rawAddress.latitude === null ? null : rawAddress.latitude;
  const longitude = rawAddress.longitude === undefined || rawAddress.longitude === null ? null : rawAddress.longitude;
  if ((latitude === null) !== (longitude === null)
    || (latitude !== null && (typeof latitude !== "number" || !Number.isFinite(latitude) || latitude < -90 || latitude > 90))
    || (longitude !== null && (typeof longitude !== "number" || !Number.isFinite(longitude) || longitude < -180 || longitude > 180))) {
    throw buildCheckoutError("INVALID_ADDRESS_LOCATION", "Delivery location coordinates are invalid.");
  }
  const additionalDetails = rawAddress.additionalDetails == null ? "" : rawAddress.additionalDetails;
  const deliveryInstructions = rawAddress.deliveryInstructions == null ? "" : rawAddress.deliveryInstructions;
  if (typeof additionalDetails !== "string" || additionalDetails.length > 240 || typeof deliveryInstructions !== "string" || deliveryInstructions.length > 500) {
    throw buildCheckoutError("INVALID_ADDRESS_DETAILS", "Delivery details are too long.");
  }
  const label = rawAddress.label == null ? "HOME" : typeof rawAddress.label === "string" ? rawAddress.label.toUpperCase() : "";
  if (!["HOME", "WORK", "OTHER"].includes(label)) throw buildCheckoutError("INVALID_ADDRESS_LABEL", "Choose a valid address label.");
  const normalizedAddress: CheckoutAddressInput = {
    ...normalizedRequired as Required<Pick<CheckoutAddressInput, "name" | "phone" | "line1" | "zone" | "district" | "pincode">>,
    label,
    additionalDetails: additionalDetails.trim(),
    deliveryInstructions: deliveryInstructions.trim(),
    latitude: latitude as number | null,
    longitude: longitude as number | null,
    ...(typeof rawAddress.email === "string" && rawAddress.email.length <= 254 ? { email: rawAddress.email.trim() } : {}),
  };

  const resolvedPincode = resolvePincode(normalizedAddress.pincode);
  if (!resolvedPincode?.serviceable || normalizedAddress.zone !== "Kathmandu" || normalizedAddress.district.toLowerCase() !== "kathmandu") {
    throw buildCheckoutError("UNSERVICEABLE_PINCODE", "Fit Bazar is accepting delivery orders inside Kathmandu only right now.");
  }

  if (!isSupportedPaymentMethod(payload.paymentMethod)) {
    throw buildCheckoutError("INVALID_PAYMENT_METHOD", "Unsupported payment method.");
  }

  if (!isDeliveryMethod(payload.deliveryMethod)) {
    throw buildCheckoutError("INVALID_DELIVERY_METHOD", "Unsupported delivery method.");
  }

  const productIds = Array.from(new Set(payload.items.map((item) => item.productId)));
  const products = await prisma.product.findMany({
    where: {
      id: { in: productIds },
      status: ProductStatus.ACTIVE,
      vendor: publicProductVendorFilter,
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
  });

  if (products.length !== productIds.length) {
    throw buildCheckoutError("PRODUCT_NOT_FOUND", "One or more products are no longer available.");
  }

  if (payload.paymentMethod === "SHOP_QR" && products.some((product) => !product.vendor.paymentQr)) {
    throw buildCheckoutError("SHOP_QR_UNAVAILABLE", "One or more shops have not added a payment QR yet. Choose another payment method.");
  }

  const productMap = new Map(products.map((product) => [product.id, product]));

  const normalizedItems = payload.items.map((item) => {
    const product = productMap.get(item.productId);

    if (!product) {
      throw buildCheckoutError("PRODUCT_NOT_FOUND", "One or more products could not be found.");
    }

    if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
      throw buildCheckoutError("INVALID_QUANTITY", "Invalid item quantity.");
    }

    if (product.stock < item.quantity) {
      throw buildCheckoutError("INSUFFICIENT_STOCK", "Insufficient stock for one or more items.");
    }
    if (item.size && product.sizes.length && !product.sizes.includes(item.size)) {
      throw buildCheckoutError("INVALID_VARIANT", "The selected size is no longer available.");
    }
    if (item.color && product.colors.length && !product.colors.includes(item.color)) {
      throw buildCheckoutError("INVALID_VARIANT", "The selected color is no longer available.");
    }

    return {
      productId: product.id,
      vendorId: product.vendorId,
      vendorUserId: product.vendor.userId,
      quantity: item.quantity,
      size: item.size,
      color: item.color,
      price: product.price,
    };
  });

  const subtotal = roundCurrency(
    normalizedItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
  );

  const siteSettings = await prisma.siteSettings.findFirst({
    select: {
      minFreeDelivery: true,
    },
  });

  const shippingAmount = roundCurrency(
    getShippingAmount({
      subtotal,
      deliveryMethod: payload.deliveryMethod,
      freeDeliveryThreshold: siteSettings?.minFreeDelivery,
    }),
  );

  const coupon = payload.couponCode
    ? normalizeCoupon(
        await prisma.coupon.findUnique({
          where: { code: payload.couponCode.trim().toUpperCase() },
          select: {
            id: true,
            code: true,
            discountPct: true,
            usedCount: true,
            maxUses: true,
            isActive: true,
            expiresAt: true,
          },
        }),
      )
    : null;

  const couponDiscountTotal = roundCurrency(coupon ? subtotal * (coupon.discountPct / 100) : 0);
  const grandTotal = roundCurrency(subtotal - couponDiscountTotal + shippingAmount);

  return {
    customerId,
    customerEmail: customer.email,
    items: normalizedItems,
    address: normalizedAddress,
    paymentMethod: payload.paymentMethod,
    deliveryMethod: payload.deliveryMethod,
    coupon,
    subtotal,
    couponDiscountTotal,
    shippingAmount,
    grandTotal,
    products,
    productMap,
  };
}

export function getCheckoutVendorBreakdown(context: PreparedCheckoutContext): CheckoutVendorBreakdown[] {
  const vendorById = Object.fromEntries(context.products.map((product) => [product.vendorId, {
    vendorName: getPublicVendorName(product.vendor),
    paymentQr: product.vendor.paymentQr,
  }]));
  if (context.items.some((item) => !vendorById[item.vendorId])) {
    throw buildCheckoutError("VENDOR_NOT_FOUND", "Vendor not found for one or more items.");
  }
  return buildVendorOrderBreakdown({
    items: context.items,
    couponDiscountTotal: context.couponDiscountTotal,
    shippingAmount: context.shippingAmount,
    vendorById,
  }).map((vendor) => ({ ...vendor, paymentQr: getQrImageUrl(vendor.paymentQr) }));
}

export async function createOrdersFromCheckoutPayload(input: {
  context: PreparedCheckoutContext;
  paymentReference?: string;
  paymentReferences?: Record<string, string>;
  checkoutGroupId?: string;
}) {
  const { context, paymentReference, paymentReferences, checkoutGroupId } = input;
  const itemsByVendor = groupItemsByVendor(context.items);
  const breakdown = getCheckoutVendorBreakdown(context);
  const vendorIds = breakdown.map((entry) => entry.vendorId);
  let didCreateOrders = false;

  const orders = await prisma.$transaction(async (tx) => {
    if (checkoutGroupId) {
      const existingOrders = await tx.order.findMany({
        where: { checkoutGroupId },
        include: {
          items: true,
        },
        orderBy: { createdAt: "asc" },
      });

      if (existingOrders.length) {
        return existingOrders;
      }
    }

    if (context.coupon) {
      const claimedCouponUses = await tx.$executeRaw`
        UPDATE "Coupon"
        SET "usedCount" = "usedCount" + 1
        WHERE "id" = ${context.coupon.id}
          AND "isActive" = true
          AND "usedCount" < "maxUses"
          AND ("expiresAt" IS NULL OR "expiresAt" > NOW())
      `;

      if (claimedCouponUses !== 1) {
        throw buildCheckoutError("COUPON_INVALID", "Coupon is no longer valid.");
      }
    }

    const createdOrders = [];

    for (let index = 0; index < vendorIds.length; index += 1) {
      const vendorId = vendorIds[index];
      const vendorItems = itemsByVendor[vendorId];
      const vendor = context.products.find((product) => product.vendorId === vendorId)?.vendor;

      if (!vendor) {
        throw buildCheckoutError("VENDOR_NOT_FOUND", "Vendor not found for one or more items.");
      }

      const couponShare = breakdown[index]?.couponDiscount ?? 0;
      const shippingShare = breakdown[index]?.shippingAmount ?? 0;
      const { totalAmount, commissionAmt, vendorPayout } = calculateOrderAmounts({
        items: vendorItems,
        commissionPct: 0, // Fit Bazar covers platform commission during the free launch.
        couponDiscountAmount: couponShare,
        shippingAmount: shippingShare,
      });
      const orderNumber = buildOrderNumber();

      const createdOrder = await tx.order.create({
        data: {
          orderNumber,
          checkoutGroupId,
          customerId: context.customerId,
          vendorId,
          totalAmount,
          commissionAmt,
          vendorPayout,
          status: "PENDING",
          paymentMethod: context.paymentMethod,
          paymentStatus: context.paymentMethod === "COD" || context.paymentMethod === "SHOP_QR" ? "PENDING" : "PAID",
          paymentReference: paymentReferences?.[vendorId] ?? paymentReference ?? undefined,
          statusHistory: {
            create: {
              actorUserId: context.customerId,
              actorRole: "CUSTOMER",
              action: "ORDER_PLACED",
              toStatus: "PENDING",
            },
          },
          deliveryAddress: {
            ...context.address,
            email: context.address.email || context.customerEmail,
            deliveryMethod: context.deliveryMethod,
            shippingAmount: shippingShare,
            couponDiscount: couponShare,
            paymentReference: paymentReferences?.[vendorId] ?? paymentReference ?? undefined,
          },
          items: {
            create: vendorItems.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              size: item.size,
              color: item.color,
              price: item.price,
            })),
          },
        },
        include: {
          items: true,
        },
      });

      createdOrders.push(createdOrder);

      for (const item of vendorItems) {
        const updatedStock = await tx.product.updateMany({
          where: {
            id: item.productId,
            stock: { gte: item.quantity },
            ...publicProductVisibilityFilter,
          },
          data: {
            stock: { decrement: item.quantity },
            totalSold: { increment: item.quantity },
          },
        });

        if (!updatedStock.count) {
          throw buildCheckoutError("INSUFFICIENT_STOCK", "Insufficient stock for one or more items.");
        }
      }

      await tx.notification.createMany({
        data: [
          {
            userId: context.customerId,
            title: context.paymentMethod === "SHOP_QR" ? "Shop payment submitted" : "Order placed successfully",
            message: context.paymentMethod === "SHOP_QR"
              ? `Your transfer reference for order ${orderNumber} was sent to ${getPublicVendorName(vendor)}. The vendor is reviewing your order.`
              : `Your order ${orderNumber} was sent to ${getPublicVendorName(vendor)} and is waiting for vendor approval.`,
            type: "ORDER",
            link: "/account/orders",
          },
          {
            userId: vendor.userId,
            title: context.paymentMethod === "SHOP_QR" ? "Shop QR payment to verify" : "New order received",
            message: context.paymentMethod === "SHOP_QR"
              ? `Order ${orderNumber} includes a customer transfer reference. Verify it in your bank app.`
              : `Order ${orderNumber} is waiting for confirmation.`,
            type: "ORDER",
            link: "/vendor/orders",
          },
        ],
      });
    }

    await tx.cartItem.deleteMany({
      where: {
        userId: context.customerId,
        OR: context.items.map((item) => ({
          productId: item.productId,
          size: item.size || null,
          color: item.color || null,
        })),
      },
    });

    didCreateOrders = true;
    return createdOrders;
  });

  if (didCreateOrders && hasConfiguredMailTransport()) {
    await sendOrderEmails(context, orders).catch((error) => {
      logger.error("[orders] Failed to send order email", error);
    });
  }

  if (didCreateOrders) {
    const orderNumbers = orders.map((order) => order.orderNumber).join(", ");
    await sendCustomerMobilePush([context.customerId], {
      title: context.paymentMethod === "SHOP_QR" ? "Shop payment submitted" : orders.length > 1 ? "Orders placed successfully" : "Order placed successfully",
      body: context.paymentMethod === "SHOP_QR"
        ? `Your transfer reference for ${orderNumbers} is waiting for shop verification. Vendor approval is pending.`
        : `${orderNumbers} ${orders.length > 1 ? "are" : "is"} waiting for vendor approval. We will notify you after each update.`,
      link: "/orders",
      type: "ORDER",
    }).catch((error) => {
      logger.error("[orders] Failed to send mobile order notification", error, { orderNumbers });
    });
    revalidateStorefrontCache();
  }

  return orders;
}

async function sendOrderEmails(context: PreparedCheckoutContext, orders: OrderForEmail[]) {
  const orderNumbers = orders.map((order) => order.orderNumber).join(", ");

  const customerEmail = context.customerEmail || context.address.email;

  if (customerEmail) {
    const customerMail = await sendMail({
      to: customerEmail,
      subject: `Order received, pending vendor approval: ${orderNumbers}`,
      text: `Your Fit Bazar order ${orderNumbers} has been received and is waiting for vendor approval. It is not confirmed yet. We will send a vendor-issued invoice after the vendor accepts it. ${buildAbsoluteAppUrl("/account/orders")}`,
      html: renderOrderPlacedEmail(context.address.name || "Customer", orderNumbers, buildAbsoluteAppUrl("/account/orders")),
    });

    if (!customerMail.delivered) {
      logger.error("[orders] Customer order receipt was not delivered", undefined, {
        orderNumbers,
        reason: customerMail.reason,
      });
    }
  }

  await Promise.all(
    orders.map(async (order) => {
      const product = context.products.find((item) => item.vendorId === order.vendorId);
      const vendorEmail = product?.vendor.user.email;
      if (!product || !vendorEmail) return;

      const vendorMail = await sendMail({
        to: vendorEmail,
        from: process.env.VENDOR_SUPPORT_EMAIL_FROM || "vendorSupport@fitbazar.com",
        subject: `New Fit Bazar order: ${order.orderNumber}`,
        text: `Order ${order.orderNumber} is waiting in your vendor dashboard.`,
        html: renderVendorOrderEmail(product.vendor.shopName, order.orderNumber, buildAbsoluteAppUrl("/vendor/orders")),
      });

      if (!vendorMail.delivered) {
        logger.error("[orders] Vendor order email was not delivered", undefined, {
          orderNumber: order.orderNumber,
          reason: vendorMail.reason,
        });
      }
    }),
  );
}

export function buildPaymentReference(prefix: string) {
  return `${prefix}-${crypto.randomBytes(8).toString("hex")}`;
}

export function mapCheckoutErrorToResponse(error: unknown) {
  if (!(error instanceof Error)) {
    return { status: 500, message: "Payment processing failed." };
  }

  switch (error.name) {
    case "ACCOUNT_SUSPENDED":
    case "CUSTOMER_ONLY":
      return { status: 403, message: error.message };
    case "MISSING_ITEMS":
    case "MISSING_ADDRESS":
    case "INVALID_PAYMENT_METHOD":
    case "INVALID_DELIVERY_METHOD":
    case "UNSERVICEABLE_PINCODE":
    case "PRODUCT_NOT_FOUND":
    case "INVALID_QUANTITY":
    case "INSUFFICIENT_STOCK":
    case "COUPON_INVALID":
    case "VENDOR_NOT_FOUND":
    case "SHOP_QR_UNAVAILABLE":
    case "SHOP_QR_REFERENCE_REQUIRED":
      return { status: 400, message: error.message };
    default:
      if (error.message.includes("not configured yet") || error.message.includes("not wired yet")) {
        return { status: 503, message: error.message };
      }
      return { status: 500, message: "Payment processing failed." };
  }
}
