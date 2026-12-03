"use client";
import { useEffect } from "react";

function record(id: string, eventType: string) {
  void fetch("/api/analytics/track", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: "/s/" + id, eventType }) }).catch(() => undefined);
}

export default function ShopContacts({ id, whatsapp, tiktok, instagram }: { id: string; whatsapp: string | null; tiktok: string | null; instagram: string | null }) {
  useEffect(() => { record(id, "SHOP_VISIT"); }, [id]);
  return <>
    {whatsapp && <a className="btn-ghost" href={`https://wa.me/${whatsapp}?text=Hello%2C%20I%20found%20your%20shop%20on%20Fit%20Bazar.`} onClick={() => record(id, "SHOP_WHATSAPP")}>WhatsApp</a>}
    {tiktok && <a className="btn-ghost" href={`https://www.tiktok.com/@${tiktok}`} onClick={() => record(id, "SHOP_TIKTOK")}>TikTok</a>}
    {instagram && <a className="btn-ghost" href={`https://www.instagram.com/${instagram}/`}>Instagram</a>}
  </>;
}
