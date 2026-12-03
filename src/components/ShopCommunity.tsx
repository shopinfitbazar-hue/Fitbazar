"use client";

import { useEffect, useState } from "react";
import { QrCode, Star } from "lucide-react";
import ShopQr from "@/components/ShopQr";
import { useLanguage } from "@/lib/LanguageContext";

export default function ShopCommunity({ id, slug, name }: { id: string; slug: string; name: string }) {
  const { lang } = useLanguage();
  const [community, setCommunity] = useState<{ followers: number; following: boolean }>();
  const [busy, setBusy] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [error, setError] = useState("");
  const path = `/api/vendors/${encodeURIComponent(slug)}/community`;

  useEffect(() => {
    const controller = new AbortController();
    fetch(path, { cache: "no-store", signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((result) => { if (!controller.signal.aborted && result) setCommunity(result); })
      .catch(() => undefined);
    return () => controller.abort();
  }, [path]);

  async function toggleFollow() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ follow: !community?.following }),
      });
      if (response.status === 401) {
        window.location.assign(`/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`);
        return;
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update follow.");
      setCommunity(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Try again.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="flex flex-wrap items-center gap-2">
    <button type="button" aria-pressed={Boolean(community?.following)} disabled={busy} onClick={toggleFollow} className="btn-primary inline-flex items-center gap-2">
      <Star size={16} />{community?.following ? (lang === "ne" ? "फलो गरियो" : "Following") : (lang === "ne" ? "फलो गर्नुहोस्" : "Follow shop")}
    </button>
    {community && <span className="text-sm text-text-muted">{community.followers} {lang === "ne" ? "फलोअर" : "followers"}</span>}
    <button type="button" aria-expanded={showQr} onClick={() => setShowQr((value) => !value)} className="btn-ghost inline-flex items-center gap-2"><QrCode size={16}/>{lang === "ne" ? "पसल QR" : "Shop QR"}</button>
    {error && <span role="alert" className="basis-full text-sm text-fb-pink">{error}</span>}
    {showQr && <div className="basis-full"><ShopQr id={id} name={name}/></div>}
  </div>;
}
