import { MessageCircle, Music2 } from "lucide-react";
import { productSocialLinks } from "@fitbazar/shared-utils";

export default function ProductSocialLinks({ name, whatsapp, tiktok, productTikTok }: {
  name: string;
  whatsapp?: string | null;
  tiktok?: string | null;
  productTikTok?: string | null;
}) {
  const links = productSocialLinks(whatsapp, productTikTok, tiktok);
  if (!links.whatsapp && !links.tiktok) return null;
  return <div className="product-card-socials mt-2 flex flex-wrap items-center gap-2">
    {links.whatsapp && <a href={links.whatsapp} target="_blank" rel="noreferrer" aria-label={`Ask about ${name} on WhatsApp`} className="inline-flex min-h-9 items-center gap-1 rounded-md bg-[#167249] px-2 text-xs font-semibold text-white"><MessageCircle size={15} aria-hidden />WhatsApp</a>}
    {links.tiktok && <a href={links.tiktok} target="_blank" rel="noreferrer" aria-label={`See ${name} or its shop on TikTok`} className="inline-flex min-h-9 items-center gap-1 rounded-md bg-[#f0f1f4] px-2 text-xs font-semibold text-text-primary"><Music2 size={15} aria-hidden />TikTok</a>}
  </div>;
}
