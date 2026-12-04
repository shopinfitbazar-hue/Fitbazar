export const CLOUDINARY_IMAGE_FORMATS = ["jpg", "jpeg", "png", "webp", "heic", "heif", "avif"] as const;

export type CloudinaryUploadPurpose = "product" | "shop-qr";

export function parseUploadPurpose(value: unknown): CloudinaryUploadPurpose | null {
  if (value === undefined || value === null || value === "product") return "product";
  return value === "shop-qr" ? "shop-qr" : null;
}

export function buildSignedUploadParams(purpose: CloudinaryUploadPurpose, timestamp: number) {
  return {
    timestamp,
    folder: purpose === "shop-qr" ? "fit-bazar-shop-qr" : "fit-bazar-products",
    allowed_formats: CLOUDINARY_IMAGE_FORMATS.join(","),
  };
}
