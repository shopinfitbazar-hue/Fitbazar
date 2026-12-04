export function allowsShopQr(order: {paymentMethod:string;paymentStatus:string;status:string}) {
  return order.paymentMethod === "COD" && order.paymentStatus === "PENDING"
    && ["RECEIVED", "PACKED", "HANDED_TO_DELIVERY"].includes(order.status);
}

export function bankReference(value: unknown) {
  if (typeof value !== "string") return null;
  const ref = value.trim();
  return /^[A-Za-z0-9][A-Za-z0-9 -]{3,63}$/.test(ref) ? ref : null;
}

export function isVendorPaymentQrUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "res.cloudinary.com" || url.hostname.endsWith(".cloudinary.com"));
  } catch {
    return false;
  }
}
