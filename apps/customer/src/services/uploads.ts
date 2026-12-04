import * as ImagePicker from "expo-image-picker";
import { api } from "@/api/client";

type CloudinarySignature = {
  timestamp: number;
  signature: string;
  cloudName: string;
  apiKey: string;
  folder: string;
};

export async function pickProductImages(multiple = true, limit = 6) {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new Error("Allow photo access to add product or shop images.");

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsMultipleSelection: multiple,
    selectionLimit: multiple ? limit : 1,
    quality: 0.84,
  });
  if (result.canceled) return [] as string[];

  const oversized = result.assets.find((asset) => (asset.fileSize ?? 0) > 8 * 1024 * 1024);
  if (oversized) throw new Error("Choose images under 8 MB each.");

  const signature = await api.post<CloudinarySignature>("/api/upload", {});
  const urls: string[] = [];
  for (const asset of result.assets) {
    const form = new FormData();
    const file = {
      uri: asset.uri,
      name: asset.fileName || `fitbazar-${Date.now()}.jpg`,
      type: asset.mimeType || "image/jpeg",
    } as unknown as Blob;
    form.append("file", file);
    form.append("api_key", signature.apiKey);
    form.append("timestamp", String(signature.timestamp));
    form.append("signature", signature.signature);
    form.append("folder", signature.folder);

    const response = await fetch(`https://api.cloudinary.com/v1_1/${signature.cloudName}/image/upload`, {
      method: "POST",
      body: form,
    });
    const uploaded = (await response.json()) as { secure_url?: string; error?: { message?: string } };
    if (!response.ok || !uploaded.secure_url) {
      throw new Error(uploaded.error?.message || "Image upload failed. Try again.");
    }
    urls.push(uploaded.secure_url);
  }
  return urls;
}

export async function pickShopQrImage() {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new Error("Allow photo access to attach your payment QR.");
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: false,
    quality: 1,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) return null;
  if (asset.fileSize && asset.fileSize > 512 * 1024) throw new Error("The QR image must be 512 KB or smaller.");
  const mime = asset.mimeType === "image/png" ? "image/png" : asset.mimeType === "image/jpeg" ? "image/jpeg" : "";
  if (!mime) throw new Error("Choose a PNG or JPEG QR image.");
  return { uri: asset.uri, mime };
}

export async function pickAndUploadShopPaymentQr() {
  const image = await pickShopQrImage();
  if (!image) return null;

  const signature = await api.post<CloudinarySignature>("/api/upload", {});
  const form = new FormData();
  form.append("file", {
    uri: image.uri,
    name: `fitbazar-shop-payment-${Date.now()}.${image.mime === "image/png" ? "png" : "jpg"}`,
    type: image.mime,
  } as unknown as Blob);
  form.append("api_key", signature.apiKey);
  form.append("timestamp", String(signature.timestamp));
  form.append("signature", signature.signature);
  form.append("folder", signature.folder);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${signature.cloudName}/image/upload`, { method: "POST", body: form });
  const uploaded = (await response.json()) as { secure_url?: string; error?: { message?: string } };
  if (!response.ok || !uploaded.secure_url) throw new Error(uploaded.error?.message || "Payment QR upload failed.");
  return uploaded.secure_url;
}
