"use client";
import { useEffect, useState } from "react";
import { shopWhatsAppUrl, vendorTikTokUrl } from "@fitbazar/shared-utils";

function record(id: string, eventType: string) {
  void fetch("/api/analytics/track", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: "/s/" + id, eventType }) }).catch(() => undefined);
}

export default function ShopContacts({ id, whatsapp, tiktok, instagram }: { id: string; whatsapp: string | null; tiktok: string | null; instagram: string | null }) {
  const [feedback, setFeedback] = useState("");
  async function shareShop() {
    const url = window.location.origin + window.location.pathname;
    try {
      if (navigator.share) await navigator.share({ title: document.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setFeedback("Shop link copied");
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setFeedback(url);
    }
  }
  useEffect(() => { record(id, "SHOP_VISIT"); }, [id]);
  const whatsappUrl = shopWhatsAppUrl(whatsapp);
  const tiktokUrl = vendorTikTokUrl(tiktok);
  return <>
    {whatsappUrl && <a className="btn-ghost" href={whatsappUrl} target="_blank" rel="noreferrer" onClick={() => record(id, "SHOP_WHATSAPP")}>WhatsApp</a>}
    {tiktokUrl && <a className="btn-ghost" href={tiktokUrl} target="_blank" rel="noreferrer" onClick={() => record(id, "SHOP_TIKTOK")}>TikTok</a>}
    {instagram && <a className="btn-ghost" href={`https://www.instagram.com/${instagram}/`}>Instagram</a>}
    <button type="button" className="btn-ghost" onClick={shareShop}>Share shop</button>
    {feedback && <span role="status" className="break-all text-sm">{feedback}</span>}
  </>;
}
