import type { CartSavingsNudgeDto } from "@fitbazar/shared-types";
import { getCustomerCartItems } from "@/lib/cart-server";
import { prisma } from "@/lib/prisma";
import { defaultSiteSettings } from "@/lib/site-settings";

type ActiveCoupon = {
  code: string;
  discountPct: number;
};

function money(value: number) {
  return `NPR ${Math.max(0, Math.round(value)).toLocaleString("en-NP")}`;
}

async function getBestActiveCoupon(): Promise<ActiveCoupon | null> {
  const coupon = await prisma.coupon.findFirst({
    where: {
      isActive: true,
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    orderBy: [{ discountPct: "desc" }, { createdAt: "desc" }],
  });

  if (!coupon || coupon.usedCount >= coupon.maxUses) return null;
  return { code: coupon.code, discountPct: coupon.discountPct };
}

export async function buildMobileSavingsNudge(userId: string): Promise<CartSavingsNudgeDto> {
  const [items, coupon, settings] = await Promise.all([
    getCustomerCartItems(userId),
    getBestActiveCoupon(),
    prisma.siteSettings.findFirst({ select: { minFreeDelivery: true } }),
  ]);
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const targetSubtotal = Math.max(0, settings?.minFreeDelivery ?? defaultSiteSettings.minFreeDelivery);
  const amountToAdd = Math.max(0, targetSubtotal - subtotal);
  const progressPct = targetSubtotal > 0 ? Math.min(100, Math.round((subtotal / targetSubtotal) * 100)) : 100;
  const unlocked = subtotal > 0 && amountToAdd === 0;
  const estimatedSavings = coupon && subtotal > 0 ? Math.round((subtotal * coupon.discountPct) / 100) : undefined;

  if (!itemCount) {
    return {
      subtotal,
      itemCount,
      headline: `Free delivery above ${money(targetSubtotal)}`,
      message: coupon ? `${coupon.discountPct}% off is also available with ${coupon.code}.` : "",
      amountToAdd: targetSubtotal,
      progressPct: 0,
      unlocked: false,
      targetSubtotal,
      estimatedSavings,
      couponCode: coupon?.code,
      discountPct: coupon?.discountPct,
    };
  }

  if (unlocked) {
    return {
      subtotal,
      itemCount,
      headline: "Free delivery unlocked",
      message: coupon ? `Save about ${money(estimatedSavings || 0)} more with ${coupon.code}.` : "Ready for checkout.",
      amountToAdd: 0,
      progressPct: 100,
      unlocked: true,
      targetSubtotal,
      estimatedSavings,
      couponCode: coupon?.code,
      discountPct: coupon?.discountPct,
    };
  }

  return {
    subtotal,
    itemCount,
    headline: `Add ${money(amountToAdd)} for free delivery`,
    message: coupon ? `${coupon.discountPct}% off is available now with ${coupon.code}.` : "",
    amountToAdd,
    progressPct,
    unlocked: false,
    targetSubtotal,
    estimatedSavings,
    couponCode: coupon?.code,
    discountPct: coupon?.discountPct,
  };
}
