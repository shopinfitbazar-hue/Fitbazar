const ADDRESS_LABELS = new Set(["HOME", "WORK", "OTHER"]);

export type SanitizedAddressInput = {
  label?: string;
  name?: string;
  phone?: string;
  line1?: string;
  additionalDetails?: string | null;
  zone?: string;
  district?: string;
  pincode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  deliveryInstructions?: string | null;
  isDefault?: boolean;
};

export function sanitizeAddressInput(input: unknown): { value?: SanitizedAddressInput; error?: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { error: "Invalid address details." };
  const body = input as Record<string, unknown>;
  const value: SanitizedAddressInput = {};
  const requiredText = ["name", "phone", "line1", "zone", "district"] as const;
  const lengths: Record<(typeof requiredText)[number], number> = { name: 120, phone: 30, line1: 240, zone: 80, district: 80 };

  for (const field of requiredText) {
    if (body[field] === undefined) continue;
    if (typeof body[field] !== "string" || !body[field].trim() || body[field].trim().length > lengths[field]) {
      return { error: `Enter a valid ${field === "line1" ? "street address" : field}.` };
    }
    value[field] = body[field].trim();
  }

  if (body.label !== undefined) {
    if (typeof body.label !== "string" || !ADDRESS_LABELS.has(body.label.toUpperCase())) return { error: "Choose Home, Work or Other for the address label." };
    value.label = body.label.toUpperCase();
  }
  for (const [field, max] of [["additionalDetails", 240], ["deliveryInstructions", 500], ["pincode", 12]] as const) {
    if (body[field] === undefined) continue;
    if (body[field] !== null && typeof body[field] !== "string") return { error: `Enter valid ${field}.` };
    const text = typeof body[field] === "string" ? body[field].trim() : "";
    if (text.length > max) return { error: `${field} is too long.` };
    value[field] = text || null;
  }

  if (body.latitude !== undefined || body.longitude !== undefined) {
    const latitude = body.latitude === null ? null : Number(body.latitude);
    const longitude = body.longitude === null ? null : Number(body.longitude);
    if (latitude === null && longitude === null) {
      value.latitude = null;
      value.longitude = null;
    } else if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude! < -90 || latitude! > 90 || longitude! < -180 || longitude! > 180) {
      return { error: "Location coordinates are invalid." };
    } else {
      value.latitude = Number(latitude!.toFixed(6));
      value.longitude = Number(longitude!.toFixed(6));
    }
  }

  if (body.isDefault !== undefined) {
    if (typeof body.isDefault !== "boolean") return { error: "Default address setting is invalid." };
    value.isDefault = body.isDefault;
  }
  return { value };
}

export function hasRequiredAddressFields(value: SanitizedAddressInput): value is SanitizedAddressInput & Required<Pick<SanitizedAddressInput, "name" | "phone" | "line1" | "zone" | "district">> {
  return Boolean(value.name && value.phone && value.line1 && value.zone && value.district);
}
