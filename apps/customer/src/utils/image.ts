import { Image } from "expo-image";
import { API_BASE_URL } from "@/api/client";

export const IMAGE_PLACEHOLDER = "L6PZfSi_.AyE_3t7t7R**0o#DgR4";

export function optimizedImageUrl(value: string | null | undefined, width = 720, quality = 88) {
  if (!value) return null;
  const source = value.startsWith("/") ? `${API_BASE_URL}${value}` : value;

  try {
    const url = new URL(source);
    if (url.hostname === "res.cloudinary.com" && url.pathname.includes("/upload/")) {
      return source.replace("/upload/", `/upload/f_auto,q_${quality},dpr_auto,c_limit,w_${width}/`);
    }
    if (url.hostname.endsWith("unsplash.com")) {
      url.searchParams.set("w", String(width));
      url.searchParams.set("q", String(quality));
      url.searchParams.set("auto", "format");
      url.searchParams.set("fit", "crop");
      return url.toString();
    }
  } catch {
    return source;
  }

  return source;
}

export function optimizedQrUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.hostname === "res.cloudinary.com" && url.pathname.includes("/upload/")) {
      return value.replace("/upload/", "/upload/f_png/");
    }
  } catch {
    return value;
  }
  return value;
}

export function prefetchImages(values: Array<string | null | undefined>, width = 480) {
  const urls = values.map((value) => optimizedImageUrl(value, width)).filter((value): value is string => Boolean(value));
  if (!urls.length) return Promise.resolve(false);
  return Image.prefetch(urls, "memory-disk").catch(() => false);
}
