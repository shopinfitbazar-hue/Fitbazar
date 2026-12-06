import { useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api } from "@/api/client";
import { useFeedback } from "@/components/FeedbackToast";
import { Screen } from "@/components/Screen";
import { pickProductImages, ProductImageUploadError } from "@/services/uploads";
import { colors, radius, spacing } from "@/styles/theme";
import { money } from "@/utils/format";
import { optimizedImageUrl } from "@/utils/image";
import { useVendorGuard } from "@/hooks/useVendorGuard";

type VendorProduct = {
  id: string;
  name: string;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  isActive: boolean;
  status: string;
  images: string[];
  category: string;
  description: string | null;
  tiktokUrl?: string | null;
  sizes: string[];
  colors: string[];
};
type ProductForm = {
  id: string;
  name: string;
  category: string;
  description: string;
  tiktokUrl: string;
  price: string;
  compareAtPrice: string;
  stock: string;
  sizes: string;
  colors: string;
  images: string[];
};

const emptyForm: ProductForm = { id: "", name: "", category: "", description: "", tiktokUrl: "", price: "", compareAtPrice: "", stock: "0", sizes: "", colors: "", images: [] };

export default function VendorProductsScreen() {
  const hasVendorAccess = useVendorGuard();
  const client = useQueryClient();
  const showFeedback = useFeedback();
  const [form, setForm] = useState<ProductForm | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState("");
  const products = useQuery({
    queryKey: ["vendor-products"],
    queryFn: () => api.get<{ products: VendorProduct[] }>("/api/vendor/products?page=1&pageSize=50"),
    enabled: hasVendorAccess,
  });
  const save = useMutation({
    mutationFn: async (value: ProductForm) => {
      const payload = {
        name: value.name.trim(),
        category: value.category.trim(),
        description: value.description.trim(),
        tiktokUrl: value.tiktokUrl.trim() || null,
        price: Number(value.price),
        compareAtPrice: value.compareAtPrice ? Number(value.compareAtPrice) : undefined,
        stock: Number(value.stock),
        sizes: value.sizes.split(",").map((part) => part.trim()).filter(Boolean),
        colors: value.colors.split(",").map((part) => part.trim()).filter(Boolean),
        images: value.images,
      };
      if (!payload.name || !payload.category || !payload.description || !payload.images.length || !Number.isFinite(payload.price) || payload.price <= 0 || !Number.isSafeInteger(payload.stock) || payload.stock < 0) {
        throw new Error("Add a name, category, description, photo, valid price and whole-number stock.");
      }
      return value.id
        ? api.request<{ product: VendorProduct }>(`/api/vendor/products/${encodeURIComponent(value.id)}`, { method: "PUT", body: payload })
        : api.post<{ product: VendorProduct }>("/api/vendor/products", payload);
    },
    onSuccess: async () => {
      setForm(null);
      showFeedback("Sent to FitBazar for admin approval.", "success");
      await Promise.all([
        client.invalidateQueries({ queryKey: ["vendor-products"] }),
        client.invalidateQueries({ queryKey: ["vendor-dashboard"] }),
      ]);
    },
    onError: (error) => showFeedback(error instanceof Error ? error.message : "Product could not be saved.", "error"),
  });

  if (!hasVendorAccess) return <Screen><ActivityIndicator color={colors.goldDark}/></Screen>;

  async function addImages() {
    if (!form || uploading || form.images.length >= 6) return;
    setUploading(true);
    try {
      const uploaded = await pickProductImages(true, 6 - form.images.length, setUploadProgress);
      if (uploaded.length) setForm((current) => current ? { ...current, images: [...current.images, ...uploaded].slice(0, 6) } : current);
    } catch (error) {
      if (error instanceof ProductImageUploadError && error.uploadedUrls.length) {
        setForm((current) => current ? { ...current, images: [...current.images, ...error.uploadedUrls].slice(0, 6) } : current);
      }
      showFeedback(error instanceof Error ? error.message : "Image upload failed.", "error");
    } finally {
      setUploading(false);
      setUploadProgress("");
    }
  }

  function moveImage(index: number, offset: -1 | 1) {
    setForm((current) => {
      if (!current) return current;
      const nextIndex = index + offset;
      if (nextIndex < 0 || nextIndex >= current.images.length) return current;
      const images = [...current.images];
      [images[index], images[nextIndex]] = [images[nextIndex], images[index]];
      return { ...current, images };
    });
  }

  return <Screen refreshing={products.isRefetching} onRefresh={() => void products.refetch()} contentStyle={styles.screen}>
    <View style={styles.heading}><View><Text style={styles.eyebrow}>VENDOR WORKSPACE</Text><Text accessibilityRole="header" style={styles.title}>Your products</Text></View><Pressable accessibilityRole="button" onPress={() => setForm({ ...emptyForm })} style={styles.addButton}><Ionicons name="add" size={19} color={colors.ink}/><Text style={styles.addText}>Add</Text></Pressable></View>
    <Text style={styles.subtitle}>Edit your catalog from your phone. Every submission is reviewed before it goes live.</Text>
    {form ? <View style={styles.form}>
      <View style={styles.formHeading}><Text style={styles.formTitle}>{form.id ? "Edit product" : "New product"}</Text><Pressable accessibilityLabel="Close editor" onPress={() => setForm(null)}><Ionicons name="close" size={23} color={colors.inkMuted}/></Pressable></View>
      <Text style={styles.hint}>Photos · {form.images.length}/6</Text>
      <View style={styles.photoRow}>
        {form.images.map((uri, index) => <View key={`${uri}-${index}`} style={styles.photoWrap}><Image alt={`Product photo ${index + 1}`} source={{ uri: optimizedImageUrl(uri, 150) || uri }} style={styles.photo}/><Pressable accessibilityLabel="Remove photo" onPress={() => setForm((current) => current ? { ...current, images: current.images.filter((_, i) => i !== index) } : current)} style={styles.removePhoto}><Ionicons name="close" size={13} color={colors.surface}/></Pressable><View style={styles.photoOrder}><Pressable accessibilityRole="button" accessibilityLabel={`Move photo ${index + 1} earlier`} disabled={index === 0} onPress={() => moveImage(index, -1)}><Ionicons name="chevron-back" size={16} color={index === 0 ? colors.inkMuted : colors.ink}/></Pressable><Text style={styles.photoIndex}>{index + 1}</Text><Pressable accessibilityRole="button" accessibilityLabel={`Move photo ${index + 1} later`} disabled={index === form.images.length - 1} onPress={() => moveImage(index, 1)}><Ionicons name="chevron-forward" size={16} color={index === form.images.length - 1 ? colors.inkMuted : colors.ink}/></Pressable></View></View>)}
        {form.images.length < 6 ? <Pressable disabled={uploading} accessibilityRole="button" onPress={() => void addImages()} style={styles.uploadButton}><Ionicons name={uploading ? "hourglass-outline" : "camera-outline"} size={22} color={colors.goldDark}/><Text style={styles.uploadText}>{uploading ? uploadProgress || "Uploading" : "Add photos"}</Text></Pressable> : null}
      </View>
      <Field label="Product name" value={form.name} onChangeText={(name) => setForm({ ...form, name })}/>
      <Field label="Category" value={form.category} onChangeText={(category) => setForm({ ...form, category })}/>
      <Field label="Description" value={form.description} multiline onChangeText={(description) => setForm({ ...form, description })}/>
      <Field label="TikTok product video URL (optional)" value={form.tiktokUrl} onChangeText={(tiktokUrl) => setForm({ ...form, tiktokUrl })}/>
      <View style={styles.twoFields}><Field label="Price (NPR)" value={form.price} keyboardType="decimal-pad" onChangeText={(price) => setForm({ ...form, price })}/><Field label="Compare at (optional)" value={form.compareAtPrice} keyboardType="decimal-pad" onChangeText={(compareAtPrice) => setForm({ ...form, compareAtPrice })}/></View>
      <View style={styles.twoFields}><Field label="Stock" value={form.stock} keyboardType="number-pad" onChangeText={(stock) => setForm({ ...form, stock })}/><Field label="Sizes (comma separated)" value={form.sizes} onChangeText={(sizes) => setForm({ ...form, sizes })}/></View>
      <Field label="Colors (comma separated)" value={form.colors} onChangeText={(colorsValue) => setForm({ ...form, colors: colorsValue })}/>
      <View style={styles.formActions}><Pressable accessibilityRole="button" onPress={() => setForm(null)} style={styles.cancelButton}><Text style={styles.cancelText}>Cancel</Text></Pressable><Pressable accessibilityRole="button" disabled={save.isPending || uploading} onPress={() => form && save.mutate(form)} style={[styles.saveButton, (save.isPending || uploading) && styles.disabled]}>{save.isPending ? <ActivityIndicator color={colors.surface}/> : <><Ionicons name="send-outline" size={16} color={colors.surface}/><Text style={styles.saveText}>Send for review</Text></>}</Pressable></View>
    </View> : null}
    {products.isLoading && !products.data ? <ActivityIndicator color={colors.goldDark}/> : null}
    {products.isError ? <View style={styles.empty}><Text style={styles.emptyTitle}>Products could not load</Text><Pressable onPress={() => void products.refetch()}><Text style={styles.link}>Try again</Text></Pressable></View> : null}
    {products.data?.products.length ? products.data.products.map((product) => {
      const image = product.images[0] ? optimizedImageUrl(product.images[0], 200) : null;
      return <View key={product.id} style={styles.card}>
        {image ? <Image alt={product.name} source={{ uri: image }} style={styles.image}/> : <View style={[styles.image, styles.placeholder]}><Ionicons name="shirt-outline" size={24} color={colors.inkMuted}/></View>}
        <View style={styles.details}><Text numberOfLines={2} style={styles.name}>{product.name}</Text><Text style={styles.meta}>{product.category}</Text><Text style={styles.price}>{money(product.price)}</Text><View style={styles.footer}><Text style={[styles.stock, product.stock <= 5 && styles.lowStock]}>{product.stock} in stock</Text><Text style={product.isActive ? styles.live : styles.draft}>{product.isActive ? "LIVE" : product.status.replaceAll("_", " ")}</Text></View><Pressable accessibilityRole="button" onPress={() => setForm({ id: product.id, name: product.name, category: product.category, description: product.description || "", price: String(product.price), compareAtPrice: product.compareAtPrice ? String(product.compareAtPrice) : "", stock: String(product.stock), sizes: product.sizes.join(", "), colors: product.colors.join(", "), tiktokUrl: product.tiktokUrl || "", images: product.images })} style={styles.editButton}><Ionicons name="create-outline" size={15} color={colors.ink}/><Text style={styles.editText}>Edit · resubmits for approval</Text></Pressable></View>
      </View>;
    }) : products.data ? <View style={styles.empty}><Ionicons name="pricetag-outline" size={26} color={colors.goldDark}/><Text style={styles.emptyTitle}>Start your catalog</Text><Text style={styles.subtitle}>Add a product with photos, price and stock. It will appear after admin approval.</Text><Pressable accessibilityRole="button" onPress={() => setForm({ ...emptyForm })} style={styles.primaryButton}><Text style={styles.primaryText}>Add your first product</Text></Pressable></View> : null}
  </Screen>;
}

function Field({ label, value, onChangeText, multiline = false, keyboardType = "default" }: { label: string; value: string; onChangeText: (value: string) => void; multiline?: boolean; keyboardType?: "default" | "decimal-pad" | "number-pad" }) {
  return <View style={styles.field}><Text style={styles.fieldLabel}>{label}</Text><TextInput value={value} onChangeText={onChangeText} keyboardType={keyboardType} multiline={multiline} textAlignVertical={multiline ? "top" : "center"} style={[styles.input, multiline && styles.multiline]}/></View>;
}

const styles = StyleSheet.create({
  screen: { paddingTop: spacing.sm }, heading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, eyebrow: { color: colors.goldDark, fontSize: 10, fontWeight: "900", letterSpacing: 1 }, title: { color: colors.ink, fontSize: 26, fontWeight: "900" }, subtitle: { color: colors.inkMuted, fontSize: 12, lineHeight: 18 },
  addButton: { minHeight: 42, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: radius.sm, backgroundColor: colors.gold, paddingHorizontal: 13 }, addText: { color: colors.ink, fontWeight: "900" },
  form: { gap: spacing.md, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, padding: spacing.md }, formHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, formTitle: { color: colors.ink, fontSize: 18, fontWeight: "900" }, hint: { color: colors.inkMuted, fontSize: 12, fontWeight: "800" }, photoRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, photoWrap: { position: "relative", alignItems: "center" }, photo: { width: 66, height: 78, borderRadius: radius.sm, backgroundColor: colors.mist }, removePhoto: { position: "absolute", top: 3, right: 3, width: 21, height: 21, alignItems: "center", justifyContent: "center", borderRadius: 11, backgroundColor: colors.ink }, photoOrder: { width: 66, height: 28, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, photoIndex: { color: colors.inkMuted, fontSize: 10, fontWeight: "800" }, uploadButton: { width: 82, height: 78, alignItems: "center", justifyContent: "center", gap: 4, borderWidth: 1, borderStyle: "dashed", borderColor: colors.gold, borderRadius: radius.sm, backgroundColor: colors.paper }, uploadText: { color: colors.goldDark, fontSize: 10, fontWeight: "800", textAlign: "center" },
  field: { flex: 1, gap: 5 }, fieldLabel: { color: colors.inkMuted, fontSize: 11, fontWeight: "800" }, input: { minHeight: 42, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.paper, paddingHorizontal: 11, color: colors.ink, fontSize: 14 }, multiline: { minHeight: 78, paddingTop: 10 }, twoFields: { flexDirection: "row", gap: spacing.sm }, formActions: { flexDirection: "row", justifyContent: "flex-end", gap: spacing.sm }, cancelButton: { minHeight: 42, justifyContent: "center", paddingHorizontal: 14 }, cancelText: { color: colors.inkMuted, fontWeight: "800" }, saveButton: { minHeight: 42, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: radius.sm, backgroundColor: colors.ink, paddingHorizontal: 14 }, saveText: { color: colors.surface, fontWeight: "900" }, disabled: { opacity: 0.55 },
  card: { minHeight: 112, flexDirection: "row", gap: spacing.md, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, padding: spacing.sm }, image: { width: 82, height: 105, borderRadius: radius.sm, backgroundColor: colors.mist }, placeholder: { alignItems: "center", justifyContent: "center" }, details: { flex: 1, justifyContent: "center", gap: 4 }, name: { color: colors.ink, fontSize: 14, fontWeight: "900" }, meta: { color: colors.inkMuted, fontSize: 11 }, price: { color: colors.ink, fontSize: 14, fontWeight: "800" }, footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm }, stock: { color: colors.inkMuted, fontSize: 11, fontWeight: "800" }, lowStock: { color: colors.danger }, live: { color: colors.success, fontSize: 9, fontWeight: "900" }, draft: { color: colors.goldDark, fontSize: 9, fontWeight: "900" }, editButton: { minHeight: 32, flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start" }, editText: { color: colors.ink, fontSize: 10, fontWeight: "800" },
  empty: { alignItems: "center", gap: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surface, padding: spacing.xl }, emptyTitle: { color: colors.ink, fontSize: 16, fontWeight: "900" }, primaryButton: { minHeight: 42, justifyContent: "center", borderRadius: radius.sm, backgroundColor: colors.ink, paddingHorizontal: 14 }, primaryText: { color: colors.surface, fontWeight: "900" }, link: { color: colors.goldDark, fontWeight: "900" },
});
