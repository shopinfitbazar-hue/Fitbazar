"use client";
import Image from "next/image";
import { useEffect, useState } from "react";

export default function ShopOrderQr({id,vendor=false}:{id:string;vendor?:boolean}) {
  const url = "/api/orders/"+encodeURIComponent(id)+"/shop-qr"+(vendor?"?view=vendor":"");
  const [qr,setQr] = useState<{eligible:boolean;image:string|null;reference:string|null}>();
  const [reference,setReference] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [version,reload] = useState(0);
  useEffect(()=>{
    const ac = new AbortController();
    fetch(url,{cache:"no-store",signal:ac.signal}).then(async r=>{
      if(!r.ok) throw new Error("Could not load order QR.");
      const data = await r.json(); if(!ac.signal.aborted) setQr(data);
    }).catch(e=>{if(!ac.signal.aborted)setError(e.message);});
    return ()=>ac.abort();
  },[url,version]);
  async function send(body:File|string) {
    setBusy(true);setError("");
    try {
      const r = await fetch(url,{method:"POST",headers:{"Content-Type":typeof body==="string"?"application/json":body.type},body:typeof body==="string"?JSON.stringify({reference:body}):body});
      if(!r.ok) throw new Error((await r.json()).error);
      reload(v=>v+1);
    } catch(e) {setError(e instanceof Error ? e.message : "Try again.");}
    finally {setBusy(false);}
  }
  if (!error && !qr?.reference && (!qr?.eligible || (!vendor && !qr.image))) return null;
  return <section className="account-no-print space-y-2 rounded-lg border border-border-light p-4">
    <h3 className="font-semibold">Shop payment QR</h3>
    {qr?.image && <Image unoptimized src={qr.image} alt="Payment QR from the shop for this order" width={210} height={210} className="max-h-64 max-w-full object-contain"/>}
    {qr?.eligible && vendor && !qr.image && <label className="block">Attach the shop QR (PNG, JPEG or WebP)<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)void send(f);}}/></label>}
    {qr?.reference ? <p>Customer reference: <strong>{qr.reference}</strong> · Check against bank records.</p> : !vendor && qr?.image && <div className="space-y-2"><p>Verify the shop name and order amount in your bank app before paying.</p><input aria-label="Bank transaction reference" placeholder="Bank transaction reference" maxLength={64} value={reference} onChange={e=>setReference(e.target.value)}/><button disabled={busy||reference.trim().length<4} className="btn-primary" onClick={()=>void send(reference)}>Attach reference</button></div>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
