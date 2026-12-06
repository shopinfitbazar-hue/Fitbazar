export type VendorAccessRequestInput = {
  shopName: string;
  description?: string;
  category?: string;
  phone?: string;
  address?: string;
  district?: string;
};

export function normalizeVendorAccessRequestInput(value: unknown): VendorAccessRequestInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const shopName = typeof input.shopName === "string" ? input.shopName.trim() : "";
  const description = typeof input.description === "string" ? input.description.trim() : "";
  const category = typeof input.category === "string" ? input.category.trim() : "";
  const phone = typeof input.phone === "string" ? input.phone.trim() : "";
  const address = typeof input.address === "string" ? input.address.trim() : "";
  const district = typeof input.district === "string" ? input.district.trim() : "";

  if (!shopName || shopName.length > 120 || description.length > 1200 || category.length > 80 || phone.length > 32 || address.length > 300 || district.length > 100) {
    return null;
  }

  return {
    shopName,
    ...(description ? { description } : {}),
    ...(category ? { category } : {}),
    ...(phone ? { phone } : {}),
    ...(address ? { address } : {}),
    ...(district ? { district } : {}),
  };
}
