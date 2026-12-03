"use client";

import { useCallback, useDeferredValue, useEffect, useState } from "react";
import Header from "@/components/Header";
import { BadgePercent, CalendarDays, CheckCircle2, ImagePlus, Search, Sparkles, Trash2 } from "lucide-react";
import SmartImage from "@/components/ui/SmartImage";
import { useLanguage } from "@/lib/LanguageContext";
import VendorSidebar from "@/components/VendorSidebar";
import CloudinaryImageUploader from "@/components/CloudinaryImageUploader";
import ImagePreviewStrip from "@/components/ImagePreviewStrip";
import { FALLBACK_PRODUCT_IMAGE, getSafeImageUrl, getShowcaseImageUrl } from "@/lib/media";

type VendorProduct = {
  id: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  totalSold: number;
  images: string[];
  isActive: boolean;
  isFestivalSale: boolean;
  isYearRoundSale: boolean;
  description: string | null;
  compareAtPrice: number | null;
  sizes: string[];
  colors: string[];
  status: "ACTIVE" | "HIDDEN" | "DRAFT" | "OUT_OF_STOCK";
};

type VendorProductsResponse = {
  products: VendorProduct[];
  vendor?: {
    shopName: string;
    isApproved: boolean;
    isSuspended: boolean;
  };
};

type VendorProductForm = {
  id: string;
  name: string;
  category: string;
  price: number;
  compareAtPrice: number;
  stock: number;
  description: string;
  sizes: string;
  colors: string;
  images: string;
  isFestivalSale: boolean;
  isYearRoundSale: boolean;
  isActive: boolean;
  status: VendorProduct["status"];
};

const createEmptyForm = (): VendorProductForm => ({
  id: "",
  name: "",
  category: "Ethnic",
  price: 0,
  compareAtPrice: 0,
  stock: 0,
  description: "",
  sizes: "S,M,L,XL",
  colors: "Red,Blue,Black",
  images: "",
  isFestivalSale: false,
  isYearRoundSale: false,
  isActive: false,
  status: "DRAFT",
});

export default function VendorProductsPage() {
  const { t } = useLanguage();
  const [products, setProducts] = useState<VendorProduct[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [operation, setOperation] = useState("stock");
  const [bulkValue, setBulkValue] = useState("");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [form, setForm] = useState<VendorProductForm>(createEmptyForm());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [vendorMeta, setVendorMeta] = useState<VendorProductsResponse["vendor"] | null>(null);
  const imageList = form.images.split(",").map((item) => item.trim()).filter(Boolean);

  const loadProducts = useCallback(async () => {
    const response = await fetch(`/api/vendor/products?q=${encodeURIComponent(deferredQuery)}`, { cache: "no-store" });
    const data = (await response.json()) as VendorProductsResponse & { error?: string };
    if (response.ok) {
      setProducts(data.products || []);
      setVendorMeta(data.vendor || null);
      setError("");
    } else {
      setProducts([]);
      setError(data.error || t("vendor_access_unavailable"));
    }
  }, [deferredQuery, t]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const startEdit = (product: VendorProduct) => {
    document.getElementById("editor-name")?.focus();
    setForm({
      id: product.id,
      name: product.name,
      category: product.category,
      price: product.price,
      compareAtPrice: product.compareAtPrice || 0,
      stock: product.stock,
      description: product.description || "",
      sizes: product.sizes.join(","),
      colors: product.colors.join(","),
      images: product.images.join(","),
      isFestivalSale: product.isFestivalSale,
      isYearRoundSale: product.isYearRoundSale,
      isActive: product.isActive,
      status: product.status,
    });
  };

  async function applyBulk() {
    const ids = products.filter(product => selected.includes(product.id)).map(product => product.id);
    if (!ids.length || saving) return;
    const value = bulkValue.trim();
    const numeric = Number(value);
    if (["price", "stock"].includes(operation) && (!value || !Number.isFinite(numeric) || numeric < 0 || (operation === "price" ? numeric === 0 : !Number.isSafeInteger(numeric)))) {
      setError("Enter a valid " + operation);
      return;
    }
    if (operation === "category" && !value) { setError("Enter a category"); return; }
    if (!window.confirm(operation === "delete" ? "Delete or discontinue " + ids.length + " products?" : "Submit " + ids.length + " products for review?")) return;
    setSaving(true);
    const failed: string[] = [];
    try {
      for (const id of ids) {
        try {
          const response = await fetch("/api/vendor/products/" + encodeURIComponent(id), operation === "delete" ? { method: "DELETE" } : {
            method: "PUT", headers: { "Content-Type": "application/json" },
            body: JSON.stringify(operation === "images" ? { images: imageList } : operation === "draft" ? { status: "DRAFT" } : { [operation]: operation === "category" ? value : numeric }),
          });
          if (!response.ok) failed.push(id);
        } catch { failed.push(id); }
      }
      setSelected(failed);
      await loadProducts();
      setMessage((ids.length - failed.length) + " updated. " + failed.length + " need retry.");
    } finally { setSaving(false); }
  }

  const resetForm = () => setForm(createEmptyForm());

  const makeCoverImage = (imageUrl: string) => {
    setForm((current) => {
      const images = current.images.split(",").map((item) => item.trim()).filter(Boolean);
      return {
        ...current,
        images: [imageUrl, ...images.filter((item) => item !== imageUrl)].join(", "),
      };
    });
  };

  const saveProduct = async () => {
    setError("");
    setMessage("");

    if (!form.name.trim() || !form.category.trim() || !form.description.trim()) {
      setError("Product name, category, and vendor-written description are required.");
      return;
    }

    if (!imageList.length) {
      setError("Add at least one product photo before sending it for approval.");
      return;
    }

    if (Number(form.price) <= 0) {
      setError("Enter a valid product price.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name,
        category: form.category,
        price: Number(form.price),
        compareAtPrice: Number(form.compareAtPrice) || undefined,
        stock: Number(form.stock),
        description: form.description,
        sizes: form.sizes.split(",").map((item) => item.trim()).filter(Boolean),
        colors: form.colors.split(",").map((item) => item.trim()).filter(Boolean),
        images: form.images.split(",").map((item) => item.trim()).filter(Boolean),
        isFestivalSale: form.isFestivalSale,
        isYearRoundSale: form.isYearRoundSale,
        isActive: false,
        status: "DRAFT",
      };

      const response = await fetch(form.id ? `/api/vendor/products/${form.id}` : "/api/vendor/products", {
        method: form.id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        resetForm();
        setMessage(t("product_saved_approval"));
        await loadProducts();
      } else {
        const data = await response.json();
        setError(data.error || "Unable to save product.");
      }
    } finally {
      setSaving(false);
    }
  };

  const removeProduct = async (id: string) => {
    if (!window.confirm(t("discontinue_product_confirm"))) return;
    const response = await fetch(`/api/vendor/products/${id}`, { method: "DELETE" });
    const data = (await response.json().catch(() => ({}))) as { error?: string; deleted?: boolean; discontinued?: boolean };
    if (response.ok) {
      setMessage(data.deleted ? t("product_deleted") : t("product_discontinued"));
      setError("");
      await loadProducts();
      if (form.id === id) resetForm();
    } else {
      setError(data.error || t("failed_to_delete_product"));
    }
  };

  return (
    <main className="bg-page">
      <Header />
      <div className="mx-auto flex max-w-site">
        <VendorSidebar
          shopName={vendorMeta?.shopName}
          isApproved={vendorMeta?.isApproved}
          isSuspended={vendorMeta?.isSuspended}
          subtitle={t("vendor_products")}
        />

        <section className="min-w-0 flex-1 p-4 md:p-6">
          <div className="rounded-[8px] bg-card p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <button type="button" onClick={() => { resetForm(); document.getElementById("editor-name")?.focus(); }} className="btn-primary">{t("add_product")}</button>
              <div className="relative min-w-0 flex-1 md:min-w-[280px]">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("search_products")} className="!pl-10" />
              </div>
            </div>
            {error ? <p className="mt-3 text-[12px] text-fb-pink">{error}</p> : null}
            {message ? <p className="mt-3 text-[12px] text-success">{message}</p> : null}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <label><input type="checkbox" checked={products.length > 0 && products.every(p => selected.includes(p.id))} onChange={e => setSelected(e.target.checked ? products.map(p => p.id) : [])} /> Select shown products</label>
            <select aria-label="Bulk action" value={operation} onChange={e => setOperation(e.target.value)}>
              <option value="stock">Set stock</option><option value="price">Set price (NPR)</option><option value="category">Change category</option><option value="images">Use photos from editor</option><option value="draft">Unpublish for review</option><option value="delete">Delete selected</option>
            </select>
            {["price","category","stock"].includes(operation) && <input aria-label={"New " + operation} value={bulkValue} onChange={e => setBulkValue(e.target.value)} />}
            <button className="btn-ghost" disabled={saving || !products.some(p => selected.includes(p.id)) || (operation === "images" && !imageList.length)} onClick={applyBulk}>Apply to selected</button>
          </div>
          <div className="mt-4 overflow-x-auto rounded-[8px] bg-card">
            <table className="w-full min-w-[900px]">
              <thead>
                <tr className="border-b border-border-light text-left text-[12px] uppercase tracking-[1px] text-text-muted">
                  <th scope="col">Select</th>
                  <th className="px-4 py-3">{t("thumbnail")}</th>
                  <th className="py-3">{t("name")}</th>
                  <th className="py-3">{t("category")}</th>
                  <th className="py-3">{t("price")} NPR</th>
                  <th className="py-3">{t("stock")}</th>
                  <th className="py-3">{t("orderStatus")}</th>
                  <th className="py-3">{t("sales_count")}</th>
                  <th className="py-3">{t("edit")}</th>
                  <th className="py-3">{t("delete")}</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.id} className="border-b border-border-light text-[13px] text-text-secondary last:border-b-0">
                    <td><input type="checkbox" aria-label={"Select " + product.name} checked={selected.includes(product.id)} onChange={e => setSelected(ids => e.target.checked ? [...ids, product.id] : ids.filter(id => id !== product.id))} /></td>
                    <td className="px-4 py-4">
                <div className="relative h-16 w-12 overflow-hidden rounded-[4px]">
                        <SmartImage src={getShowcaseImageUrl(getSafeImageUrl(product.images[0], FALLBACK_PRODUCT_IMAGE))} alt={product.name} fill className="object-cover" />
                      </div>
                    </td>
                    <td className="font-medium text-text-primary">{product.name}</td>
                    <td>{product.category}</td>
                    <td>{product.price}</td>
                    <td className={product.stock < 10 ? "text-fb-orange" : ""}>{product.stock}</td>
                    <td>
                      <span className={`badge ${product.status === "ACTIVE" ? "badge-green" : product.status === "OUT_OF_STOCK" ? "badge-orange" : "badge-amber"}`}>
                        {product.status === "ACTIVE"
                          ? t("active")
                          : product.status === "OUT_OF_STOCK"
                            ? t("out_of_stock")
                            : product.status === "DRAFT"
                              ? t("draft")
                              : t("hidden")}
                      </span>
                    </td>
                    <td>{product.totalSold}</td>
                    <td><button type="button" onClick={() => startEdit(product)} className="text-fb-pink">{t("edit")}</button></td>
                    <td><button type="button" onClick={() => removeProduct(product.id)} className="text-fb-pink"><Trash2 className="h-4 w-4" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 rounded-[8px] bg-card p-5">
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-fb-pink-bg px-3 py-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-fb-pink">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Admin approval
                </div>
                <h2 className="mt-3 text-[20px] font-semibold text-text-primary">{form.id ? t("edit_product") : t("add_product")}</h2>
                <p className="mt-1 text-[13px] text-text-muted">Write the product story yourself, add photos, and send the draft for review.</p>
              </div>
              {imageList[0] ? (
                <div className="flex items-center gap-3 rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-3">
                  <div className="relative h-20 w-16 overflow-hidden rounded-[6px] bg-[#f7f1ea]">
                    <SmartImage src={getShowcaseImageUrl(getSafeImageUrl(imageList[0], FALLBACK_PRODUCT_IMAGE))} alt="Cover preview" fill className="object-cover" />
                  </div>
                  <div className="max-w-[180px] text-[12px] text-text-muted">
                    <span className="mb-1 flex items-center gap-1 font-semibold text-text-primary">
                      <Sparkles className="h-3.5 w-3.5 text-fb-pink" />
                      Customer cover
                    </span>

                  </div>
                </div>
              ) : null}
            </div>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("product_name")}</label>
                <input id="editor-name" aria-label={t("product_name")} className="scroll-mt-32" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
              </div>
              <div>
                <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("category")}</label>
                <input value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))} />
              </div>
              <div>
                <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("price")}</label>
                <input type="number" value={form.price || ""} onChange={(event) => setForm((current) => ({ ...current, price: Number(event.target.value) }))} />
              </div>
              <div>
                <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("original_price")}</label>
                <input type="number" value={form.compareAtPrice || ""} onChange={(event) => setForm((current) => ({ ...current, compareAtPrice: Number(event.target.value) }))} />
              </div>
              <div>
                <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("stock")}</label>
                <input type="number" value={form.stock || ""} onChange={(event) => setForm((current) => ({ ...current, stock: Number(event.target.value) }))} />
              </div>
              <div className="md:col-span-2">
                <label className="mb-2 flex items-center gap-2 text-[12px] uppercase tracking-[1px] text-text-muted">
                  <ImagePlus className="h-4 w-4" />
                  Product photos
                </label>
                <CloudinaryImageUploader
                  buttonLabel="Add product photos"
                  enableCamera
                  onUploaded={(urls) =>
                      setForm((current) => ({
                        ...current,
                        images: [...current.images.split(",").map((item) => item.trim()).filter(Boolean), ...urls].join(", "),
                      }))
                    }
                />
                <div className="mt-3">
                  <ImagePreviewStrip
                    images={imageList}
                    emptyText={t("no_images_uploaded_yet")}
                    showShowcasePreview
                    onMakeCover={makeCoverImage}
                    onRemove={(imageUrl) =>
                      setForm((current) => ({
                        ...current,
                        images: current.images
                          .split(",")
                          .map((item) => item.trim())
                          .filter((item) => item && item !== imageUrl)
                          .join(", "),
                      }))
                    }
                  />
                </div>
                <details className="mt-3 rounded-[8px] border border-border-light bg-[var(--bg-surface)] p-3">
                  <summary className="cursor-pointer text-[12px] font-semibold uppercase tracking-[0.14em] text-text-muted">
                    Raw image URLs
                  </summary>
                  <textarea rows={3} value={form.images} onChange={(event) => setForm((current) => ({ ...current, images: event.target.value }))} className="mt-3" />
                </details>
              </div>
              <div className="md:col-span-2">
                <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("description")}</label>
                <textarea
                  rows={5}
                  value={form.description}
                  onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                  placeholder="Describe fabric, fit, occasion, care, and what makes this piece special."
                />
              </div>
              <div className="md:col-span-2">
                <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("sizes_csv")}</label>
                <input value={form.sizes} onChange={(event) => setForm((current) => ({ ...current, sizes: event.target.value }))} />
              </div>
              <div className="md:col-span-2">
                <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">{t("colors_csv")}</label>
                <input value={form.colors} onChange={(event) => setForm((current) => ({ ...current, colors: event.target.value }))} />
              </div>
              <div className="md:col-span-2">
                <label className="mb-2 block text-[12px] uppercase tracking-[1px] text-text-muted">Selling options</label>
                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    { key: "isFestivalSale", label: t("festival_sale"), hint: "Seasonal campaign", icon: CalendarDays },
                    { key: "isYearRoundSale", label: t("always_on"), hint: "Keep discount live", icon: BadgePercent },
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = form[item.key as keyof typeof form] as boolean;

                    return (
                      <button
                        key={item.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setForm((current) => ({ ...current, [item.key]: !active }))}
                        className={`flex min-h-[74px] items-center gap-3 rounded-[8px] border p-4 text-left transition-shadow ${
                          active ? "border-fb-pink bg-fb-pink-bg shadow-[var(--shadow-sm)]" : "border-border-light bg-[var(--bg-surface)] hover:shadow-[var(--shadow-sm)]"
                        }`}
                      >
                        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${active ? "bg-white text-fb-pink" : "bg-white text-text-muted"}`}>
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[13px] font-semibold leading-5 text-text-primary">{item.label}</span>
                          <span className="mt-0.5 block text-[12px] leading-4 text-text-muted">{item.hint}</span>
                        </span>
                      </button>
                    );
                  })}
                  <div className="flex min-h-[74px] items-center gap-3 rounded-[8px] border border-[rgba(188,108,37,0.18)] bg-[var(--amber-bg)] p-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-fb-orange">
                      <CheckCircle2 className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold leading-5 text-text-primary">Admin approval</span>
                      <span className="mt-0.5 block text-[12px] leading-4 text-fb-orange">Draft until approved</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>
            <div className="mt-5 flex gap-3">
              <button type="button" onClick={saveProduct} className="btn-primary" disabled={saving}>{saving ? `${t("save")}...` : form.id ? t("update_product") : t("create_product")}</button>
              <button type="button" onClick={resetForm} className="btn-ghost">{t("reset")}</button>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
