const allowedTikTokHosts = new Set(["tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com"]);

export function normalizeTikTokUrl(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (typeof value !== "string" || value.length > 500) return undefined;

  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || !allowedTikTokHosts.has(url.hostname.toLowerCase()) || url.username || url.password) return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

export function vendorTikTokUrl(value?: string | null) {
  if (!value) return null;
  const input = value.trim();
  const savedUrl = normalizeTikTokUrl(input);
  if (savedUrl) return savedUrl;
  const handle = input.replace(/^@/, "");
  return /^[a-zA-Z0-9._]{1,24}$/.test(handle) ? `https://www.tiktok.com/@${encodeURIComponent(handle)}` : null;
}

export function shopWhatsAppUrl(value?: string | null) {
  if (!value || !/^[+\d\s().-]+$/.test(value.trim())) return null;
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (/^9[678]\d{8}$/.test(digits)) digits = `977${digits}`;
  return /^[1-9]\d{7,14}$/.test(digits) ? `https://wa.me/${digits}` : null;
}

export function productSocialLinks(whatsapp?: string | null, productTikTok?: string | null, shopTikTok?: string | null) {
  return { whatsapp: shopWhatsAppUrl(whatsapp), tiktok: normalizeTikTokUrl(productTikTok) || vendorTikTokUrl(shopTikTok) };
}
