export function allowsShopQr(order: {paymentMethod:string;paymentStatus:string;status:string}) {
  return order.paymentMethod === "COD" && order.paymentStatus === "PENDING"
    && ["RECEIVED", "PACKED", "HANDED_TO_DELIVERY"].includes(order.status);
}

export function bankReference(value: unknown) {
  if (typeof value !== "string") return null;
  const ref = value.trim();
  return /^[A-Za-z0-9][A-Za-z0-9 -]{3,63}$/.test(ref) ? ref : null;
}

export function normalizeShopQrPaymentReferences(value: unknown, vendorIds: string[]) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const submitted = value as Record<string, unknown>;
  const references: Record<string, string> = {};
  for (const vendorId of Array.from(new Set(vendorIds))) {
    const reference = bankReference(submitted[vendorId]);
    if (!reference) return null;
    references[vendorId] = reference;
  }
  return references;
}

export function detectShopQrMime(bytes: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | null {
  if (bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => bytes[index] === byte)) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp";
  return null;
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
