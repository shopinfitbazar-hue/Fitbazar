const allowedTikTokHosts = new Set(["tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com"]);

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
  return /^[a-zA-Z0-9._]{2,24}$/.test(handle) ? `https://www.tiktok.com/@${encodeURIComponent(handle)}` : null;
}
