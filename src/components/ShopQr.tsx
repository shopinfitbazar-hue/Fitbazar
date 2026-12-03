"use client";

import Image from "next/image";
import { toQR } from "toqr";
import { useEffect, useState } from "react";

export default function ShopQr({ id, name }: { id: string; name: string }) {
  const [images, setImages] = useState({ png: "", svg: "" });
  useEffect(() => {
    const matrix = toQR(new URL("/s/" + encodeURIComponent(id), window.location.origin).href);
    const width = Math.sqrt(matrix.length);
    const size = width + 8;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size * 12;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(12, 12);
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "black";
    const path: string[] = [];
    matrix.forEach((on, i) => {
      if (!on) return;
      const x = i % width + 4;
      const y = Math.floor(i / width) + 4;
      path.push(`M${x} ${y}h1v1h-1z`);
      ctx.fillRect(x, y, 1, 1);
    });
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="${path.join("")}"/></svg>`;
    setImages({ png: canvas.toDataURL("image/png"), svg: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg) });
  }, [id]);
  if (!images.png) return null;
  return <section aria-label="Shop QR code" className="mb-4">
    <style media="print">{`body * { visibility: hidden } #shop-poster, #shop-poster * { visibility: visible } #shop-poster { position:absolute; inset:0; text-align:center; } #shop-poster img { margin:auto; width:65%; }`}</style>
    <div id="shop-poster"><h2>{name}</h2><Image unoptimized src={images.png} alt={"Scan to visit " + name} width="180" height="180" /><p>Shop on Fit Bazar</p></div>
    <div className="flex flex-wrap gap-2"><a download="shop-qr.png" className="btn-ghost" href={images.png}>Download PNG</a><a download="shop-qr.svg" className="btn-ghost" href={images.svg}>Download SVG</a><button className="btn-ghost" onClick={() => window.print()}>Print poster</button></div>
  </section>;
}
