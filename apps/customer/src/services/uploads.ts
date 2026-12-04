import * as ImagePicker from "expo-image-picker";
import { api } from "@/api/client";

type CloudinarySignature = {
  timestamp: number;
  signature: string;
  cloudName: string;
  apiKey: string;
  folder: string;
  allowedFormats: string;
  purpose: "product" | "shop-qr";
};

type ImageAsset = ImagePicker.ImagePickerAsset;

export class ProductImageUploadError extends Error {
  constructor(message: string, readonly uploadedUrls: string[]) {
    super(message);
    this.name = "ProductImageUploadError";
  }
}

function extensionOf(asset: ImageAsset) {
  const name = asset.fileName || asset.uri;
  return name.match(/\.([a-z0-9]+)(?:[?#].*)?$/i)?.[1]?.toLowerCase() || "";
}

function mimeOf(asset: ImageAsset) {
  const mime = asset.mimeType?.split(";")[0]?.toLowerCase();
  if (mime?.startsWith("image/")) return mime;
  const extension = extensionOf(asset);
  const known: Record<string, string> = {
    jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
    heic: "image/heic", heif: "image/heif", avif: "image/avif",
  };
  return known[extension] || "application/octet-stream";
}

async function uploadAsset(asset: ImageAsset, purpose: CloudinarySignature["purpose"], onProgress?: (percent: number) => void) {
  const signature = await api.post<CloudinarySignature>("/api/upload", { purpose });
  const form = new FormData();
  const extension = extensionOf(asset);
  form.append("file", {
    uri: asset.uri,
    name: asset.fileName || `fitbazar-${Date.now()}${extension ? `.${extension}` : ""}`,
    type: mimeOf(asset),
  } as unknown as Blob);
  form.append("api_key", signature.apiKey);
  form.append("timestamp", String(signature.timestamp));
  form.append("signature", signature.signature);
  form.append("folder", signature.folder);
  form.append("allowed_formats", signature.allowedFormats);

  return new Promise<string>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `https://api.cloudinary.com/v1_1/${signature.cloudName}/image/upload`);
    request.responseType = "text";
    request.timeout = 120_000;
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = () => reject(new Error("Network interrupted. Check your connection and retry."));
    request.ontimeout = () => reject(new Error("Upload took too long. Check your connection and retry."));
    request.onload = () => {
      let result: { secure_url?: string; error?: { message?: string } } = {};
      try { result = JSON.parse(request.responseText || "{}"); } catch { /* Use the safe provider error below. */ }
      if (request.status < 200 || request.status >= 300 || !result.secure_url) {
        reject(new Error(result.error?.message || "This image could not be uploaded. Try a JPG, PNG, WebP, AVIF, HEIC or HEIF image."));
        return;
      }
      resolve(result.secure_url);
    };
    request.send(form);
  });
}

async function pickImages(multiple: boolean, limit: number) {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new Error("Allow photo access to add product or shop images.");

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsMultipleSelection: multiple,
    selectionLimit: multiple ? limit : 1,
    allowsEditing: false,
  });
  return result.canceled ? [] : result.assets;
}

export async function pickProductImages(multiple = true, limit = 6, onProgress?: (label: string) => void) {
  const assets = await pickImages(multiple, limit);
  const results: Array<string | null> = Array(assets.length).fill(null);
  const failures: Error[] = [];
  let nextIndex = 0;
  const worker = async () => {
    while (nextIndex < assets.length) {
      const index = nextIndex++;
      onProgress?.(`${index + 1}/${assets.length}`);
      try {
        results[index] = await uploadAsset(assets[index], "product", (percent) => onProgress?.(`${index + 1}/${assets.length} · ${percent}%`));
      } catch (error) {
        failures.push(error instanceof Error ? error : new Error("Some images could not be uploaded."));
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, assets.length) }, () => worker()));
  const urls = results.filter((url): url is string => Boolean(url));
  if (failures.length) throw new ProductImageUploadError(`${urls.length} uploaded; ${failures.length} need retry. ${failures[0].message}`, urls);
  return urls;
}

export async function pickShopQrImage() {
  const assets = await pickImages(false, 1);
  const asset = assets[0];
  if (!asset) return null;
  const mime = mimeOf(asset);
  if (!["image/png", "image/jpeg", "image/webp"].includes(mime)) {
    throw new Error("For an order QR attachment, choose a PNG, JPG or WebP image. Save other QR formats in Shop settings.");
  }
  return { uri: asset.uri, mime };
}

export async function pickAndUploadShopPaymentQr(onProgress?: (label: string) => void) {
  const assets = await pickImages(false, 1);
  const asset = assets[0];
  if (!asset) return null;
  return uploadAsset(asset, "shop-qr", (percent) => onProgress?.(`${percent}%`));
}
