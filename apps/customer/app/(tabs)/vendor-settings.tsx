import { useState } from "react";
import { ActivityIndicator, Image, Linking, Pressable, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api } from "@/api/client";
import { useFeedback } from "@/components/FeedbackToast";
import { Screen } from "@/components/Screen";
import { pickAndUploadShopPaymentQr, pickProductImages } from "@/services/uploads";
import { colors, radius, spacing } from "@/styles/theme";
import { useVendorGuard } from "@/hooks/useVendorGuard";
import { optimizedQrUrl } from "@/utils/image";
import { StorefrontQr } from "@/components/StorefrontQr";
import { PhoneNumberInput } from "@/components/PhoneNumberInput";

type VendorSettings = {
  vendor: { id: string; shopName: string; description: string | null; category: string | null; logo: string | null; banner: string | null; whatsapp: string | null; instagram: string | null; tiktok: string | null; phone: string | null; panNumber: string | null; bankAccount: string | null; paymentQr: string | null; isApproved: boolean };
  owner: { name: string | null; phone: string | null };
};
type ShopForm = {
  shopName: string; description: string; category: string; logo: string; banner: string; whatsapp: string; instagram: string; tiktok: string; phone: string; panNumber: string; bankAccount: string; paymentQr: string; ownerName: string; ownerPhone: string;
};
export default function VendorSettingsScreen() {
  const hasVendorAccess = useVendorGuard();
  const client = useQueryClient();
  const showFeedback = useFeedback();
  const [form, setForm] = useState<ShopForm | null>(null);
  const [uploading, setUploading] = useState<"logo" | "banner" | "paymentQr" | null>(null);
  const [uploadProgress, setUploadProgress] = useState("");
  const settings = useQuery({
    queryKey: ["vendor-settings"],
    queryFn: () => api.get<VendorSettings>("/api/vendor/settings"),
    enabled: hasVendorAccess,
  });
  const save = useMutation({
    mutationFn: (body: ShopForm) => api.request<VendorSettings>("/api/vendor/settings", { method: "PUT", body }),
    onSuccess: async () => {
      showFeedback("Your shop page is updated.", "success");
      await Promise.all([
        client.invalidateQueries({ queryKey: ["vendor-settings"] }),
        client.invalidateQueries({ queryKey: ["vendor-dashboard"] }),
        client.invalidateQueries({ queryKey: ["mobile-storefront"] }),
      ]);
      setForm(null);
    },
    onError: (error) => showFeedback(error instanceof Error ? error.message : "Shop changes could not be saved.", "error"),
  });

  if (!hasVendorAccess) return <Screen><ActivityIndicator color={colors.goldDark}/></Screen>;

  function edit() {
    const vendor = settings.data?.vendor;
    const owner = settings.data?.owner;
    if (!vendor) return;
    setForm({
      shopName: vendor.shopName || "", description: vendor.description || "", category: vendor.category || "", logo: vendor.logo || "", banner: vendor.banner || "", whatsapp: vendor.whatsapp || "", instagram: vendor.instagram || "", tiktok: vendor.tiktok || "", phone: vendor.phone || "", panNumber: vendor.panNumber || "", bankAccount: vendor.bankAccount || "", paymentQr: vendor.paymentQr || "", ownerName: owner?.name || "", ownerPhone: owner?.phone || "",
    });
  }

  async function upload(field: "logo" | "banner" | "paymentQr") {
    setUploading(field);
    try {
      if (field === "paymentQr") {
        const url = await pickAndUploadShopPaymentQr(setUploadProgress);
        if (url) setForm((current) => current ? { ...current, paymentQr: url } : current);
      } else {
        const [url] = await pickProductImages(false, 1, setUploadProgress);
        if (url) setForm((current) => current ? { ...current, [field]: url } : current);
      }
    } catch (error) {
      showFeedback(error instanceof Error ? error.message : "Image upload failed.", "error");
    } finally {
      setUploading(null);
      setUploadProgress("");
    }
  }

  async function sharePaymentQr() {
    if (!form?.paymentQr) return;
    try {
      const qrUrl = optimizedQrUrl(form.paymentQr) || form.paymentQr;
      await Share.share({ title: `${form.shopName} payment QR`, message: qrUrl, url: qrUrl });
    } catch {
      showFeedback("Could not open the share menu.", "error");
    }
  }

  async function shareStorefront(url: string) {
    try {
      await Share.share({ title: `${form?.shopName || "FitBazar shop"}`, message: url, url });
    } catch {
      showFeedback("Could not open the share menu.", "error");
    }
  }

  async function openSocial(kind: "whatsapp" | "tiktok" | "instagram", value: string) {
    const url = kind === "whatsapp"
      ? `https://wa.me/${value.replace(/\D/g, "")}`
      : /^https?:\/\//i.test(value)
        ? value
        : `https://www.${kind}.com/${kind === "tiktok" ? "@" : ""}${value.replace(/^@/, "")}`;
    try {
      await Linking.openURL(url);
    } catch {
      showFeedback("Could not open this social profile.", "error");
    }
  }

  const shop = settings.data?.vendor;
  return <Screen refreshing={settings.isRefetching} onRefresh={() => void settings.refetch()} contentStyle={styles.screen}>
    <View style={styles.heading}><View><Text style={styles.eyebrow}>YOUR PUBLIC STOREFRONT</Text><Text accessibilityRole="header" style={styles.title}>Shop page</Text></View><Pressable accessibilityRole="button" onPress={form ? () => setForm(null) : edit} style={styles.editButton}><Ionicons name={form ? "close" : "create-outline"} size={18} color={colors.ink}/><Text style={styles.editLabel}>{form ? "Close" : "Edit shop"}</Text></Pressable></View>
    {settings.isLoading && !shop ? <ActivityIndicator color={colors.goldDark}/> : null}
    {settings.isError ? <View style={styles.panel}><Text style={styles.body}>Shop details could not load.</Text><Pressable onPress={() => void settings.refetch()}><Text style={styles.link}>Try again</Text></Pressable></View> : null}
    {shop && !form ? <View style={styles.panel}>
      {shop.banner ? <Image alt={`${shop.shopName} storefront cover`} source={{ uri: shop.banner }} style={styles.banner}/> : <View style={[styles.banner, styles.bannerEmpty]}><Ionicons name="images-outline" size={26} color={colors.goldDark}/></View>}
      <View style={styles.shopIdentity}>{shop.logo ? <Image alt={`${shop.shopName} logo`} source={{ uri: shop.logo }} style={styles.logo}/> : <View style={[styles.logo, styles.logoEmpty]}><Ionicons name="storefront-outline" size={22} color={colors.goldDark}/></View>}<View style={styles.shopText}><Text style={styles.shopName}>{shop.shopName}</Text><Text style={styles.body}>{shop.category || "Fashion & lifestyle"}</Text></View><View style={styles.status}><Text style={styles.statusText}>{shop.isApproved ? "LIVE" : "IN REVIEW"}</Text></View></View>
      <Text style={styles.description}>{shop.description || "Add a short introduction to your shop."}</Text>
      <View style={styles.socialRow}>
        {shop.whatsapp ? <Pressable accessibilityRole="link" onPress={() => void openSocial("whatsapp", shop.whatsapp!)} style={styles.social}><Ionicons name="logo-whatsapp" size={17} color="#168c54"/><Text style={styles.socialLabel}>WhatsApp · {shop.whatsapp}</Text></Pressable> : null}
        {shop.tiktok ? <Pressable accessibilityRole="link" onPress={() => void openSocial("tiktok", shop.tiktok!)} style={styles.social}><Ionicons name="logo-tiktok" size={17} color={colors.ink}/><Text style={styles.socialLabel}>TikTok · {shop.tiktok}</Text></Pressable> : null}
        {shop.instagram ? <Pressable accessibilityRole="link" onPress={() => void openSocial("instagram", shop.instagram!)} style={styles.social}><Ionicons name="logo-instagram" size={17} color="#c13584"/><Text style={styles.socialLabel}>Instagram · {shop.instagram}</Text></Pressable> : null}
      </View>
      <StorefrontQr shopId={shop.id} shopName={shop.shopName} onShare={(url) => void shareStorefront(url)} />
      <Text style={styles.helper}>Edit your shop details and social links here. Updates are shared with the FitBazar storefront.</Text>
    </View> : null}
    {form ? <View style={styles.panel}>
      <Text style={styles.sectionTitle}>Store identity</Text>
      <Field label="Shop name" value={form.shopName} onChangeText={(shopName) => setForm({ ...form, shopName })}/>
      <Field label="Category" value={form.category} onChangeText={(category) => setForm({ ...form, category })}/>
      <Field label="About your shop" value={form.description} multiline onChangeText={(description) => setForm({ ...form, description })}/>
      <View style={styles.imagesRow}>{(["logo", "banner"] as const).map((field) => <View key={field} style={styles.imageControl}>
        {form[field] ? <Image alt={field === "logo" ? "Shop logo preview" : "Shop cover preview"} source={{ uri: form[field] }} style={field === "logo" ? styles.logoPreview : styles.bannerPreview}/> : <View style={[styles.bannerPreview, styles.bannerEmpty]}><Ionicons name="image-outline" size={21} color={colors.goldDark}/></View>}
        <Pressable disabled={uploading !== null} onPress={() => void upload(field)} style={styles.imageButton}><Ionicons name="cloud-upload-outline" size={15} color={colors.ink}/><Text style={styles.imageButtonText}>{uploading === field ? uploadProgress || "Uploading" : field === "logo" ? "Shop logo" : "Cover photo"}</Text></Pressable>
      </View>)}</View>
      <Text style={styles.sectionTitle}>Social connections</Text>
      <View style={styles.integration}>
        <View style={styles.integrationHeading}><Ionicons name="logo-whatsapp" size={20} color="#168c54"/><View style={styles.integrationCopy}><Text style={styles.integrationTitle}>WhatsApp</Text><Text style={styles.integrationHint}>Customers can contact your shop directly.</Text></View></View>
        <PhoneNumberInput value={form.whatsapp} onChange={(whatsapp) => setForm({ ...form, whatsapp })} placeholder="98XXXXXXXX"/>
      </View>
      <View style={styles.integration}>
        <View style={styles.integrationHeading}><Ionicons name="logo-tiktok" size={20} color={colors.ink}/><View style={styles.integrationCopy}><Text style={styles.integrationTitle}>TikTok</Text><Text style={styles.integrationHint}>Enter a username or full profile link.</Text></View></View>
        <Field label="TikTok profile" value={form.tiktok} onChangeText={(tiktok) => setForm({ ...form, tiktok })}/>
      </View>
      <View style={styles.integration}>
        <View style={styles.integrationHeading}><Ionicons name="logo-instagram" size={20} color="#c13584"/><View style={styles.integrationCopy}><Text style={styles.integrationTitle}>Instagram</Text><Text style={styles.integrationHint}>Enter a username or full profile link.</Text></View></View>
        <Field label="Instagram profile" value={form.instagram} onChangeText={(instagram) => setForm({ ...form, instagram })}/>
      </View>
      <Text style={styles.sectionTitle}>Shop contact</Text>
      <View style={styles.field}><Text style={styles.fieldLabel}>Shop phone</Text><PhoneNumberInput value={form.phone} onChange={(phone) => setForm({ ...form, phone })}/></View>
      <Text style={styles.sectionTitle}>Account details</Text>
      <Field label="Owner name" value={form.ownerName} onChangeText={(ownerName) => setForm({ ...form, ownerName })}/>
      <View style={styles.field}><Text style={styles.fieldLabel}>Owner phone</Text><PhoneNumberInput value={form.ownerPhone} onChange={(ownerPhone) => setForm({ ...form, ownerPhone })}/></View>
      <Field label="PAN number" value={form.panNumber} onChangeText={(panNumber) => setForm({ ...form, panNumber })}/>
      <Field label="Bank account" value={form.bankAccount} onChangeText={(bankAccount) => setForm({ ...form, bankAccount })}/>
      <View style={styles.paymentQrPanel}>
        <View style={styles.paymentQrCopy}><Text style={styles.fieldLabel}>Shop payment QR</Text><Text style={styles.body}>Customers can scan this from checkout and submit the transfer reference for your confirmation.</Text></View>
        {form.paymentQr ? <Image alt="Shop payment QR preview" source={{ uri: optimizedQrUrl(form.paymentQr) || form.paymentQr }} resizeMode="contain" style={styles.paymentQrImage}/> : null}
        <View style={styles.paymentQrActions}><Pressable disabled={uploading !== null} onPress={() => void upload("paymentQr")} style={styles.imageButton}><Ionicons name="qr-code-outline" size={15} color={colors.ink}/><Text style={styles.imageButtonText}>{uploading === "paymentQr" ? uploadProgress || "Uploading" : form.paymentQr ? "Replace payment QR" : "Add payment QR"}</Text></Pressable>{form.paymentQr ? <><Pressable accessibilityRole="button" onPress={() => void sharePaymentQr()} style={styles.imageButton}><Ionicons name="share-social-outline" size={15} color={colors.ink}/><Text style={styles.imageButtonText}>Share payment QR</Text></Pressable><Pressable accessibilityRole="button" onPress={() => setForm({ ...form, paymentQr: "" })}><Text style={styles.removeQr}>Remove</Text></Pressable></> : null}</View>
      </View>
      <Pressable accessibilityRole="button" disabled={save.isPending || uploading !== null} onPress={() => form && save.mutate(form)} style={[styles.saveButton, (save.isPending || uploading !== null) && styles.disabled]}>{save.isPending ? <ActivityIndicator color={colors.surface}/> : <><Ionicons name="checkmark" size={18} color={colors.surface}/><Text style={styles.saveText}>Save shop page</Text></>}</Pressable>
    </View> : null}
  </Screen>;
}

function Field({ label, value, onChangeText, multiline = false, keyboardType = "default" }: { label: string; value: string; onChangeText: (value: string) => void; multiline?: boolean; keyboardType?: "default" | "phone-pad" }) {
  return <View style={styles.field}><Text style={styles.fieldLabel}>{label}</Text><TextInput value={value} onChangeText={onChangeText} keyboardType={keyboardType} multiline={multiline} textAlignVertical={multiline ? "top" : "center"} style={[styles.input, multiline && styles.multiline]}/></View>;
}

const styles = StyleSheet.create({
  screen: { paddingTop: spacing.sm }, heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm }, eyebrow: { color: colors.goldDark, fontSize: 10, fontWeight: "900", letterSpacing: 1 }, title: { color: colors.ink, fontSize: 26, fontWeight: "900" }, editButton: { minHeight: 40, flexDirection: "row", alignItems: "center", gap: 5, borderRadius: radius.sm, backgroundColor: colors.gold, paddingHorizontal: 11 }, editLabel: { color: colors.ink, fontSize: 12, fontWeight: "900" }, panel: { gap: spacing.md, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, padding: spacing.md }, banner: { width: "100%", height: 130, borderRadius: radius.sm, backgroundColor: colors.mist }, bannerEmpty: { alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line, borderStyle: "dashed" }, shopIdentity: { flexDirection: "row", alignItems: "center", gap: spacing.sm }, logo: { width: 54, height: 54, borderRadius: radius.sm, backgroundColor: colors.mist }, logoEmpty: { alignItems: "center", justifyContent: "center" }, shopText: { flex: 1, gap: 3 }, shopName: { color: colors.ink, fontSize: 17, fontWeight: "900" }, body: { color: colors.inkMuted, fontSize: 12 }, status: { borderRadius: 14, backgroundColor: "#edf7f0", paddingHorizontal: 9, paddingVertical: 5 }, statusText: { color: colors.success, fontSize: 9, fontWeight: "900" }, description: { color: colors.ink, fontSize: 13, lineHeight: 20 }, socialRow: { gap: spacing.sm }, social: { flexDirection: "row", alignItems: "center", gap: 7 }, socialLabel: { color: colors.inkMuted, fontSize: 12, fontWeight: "700" }, helper: { color: colors.inkMuted, fontSize: 11, lineHeight: 17, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: spacing.sm },
  sectionTitle: { color: colors.ink, fontSize: 14, fontWeight: "900", marginTop: spacing.sm }, integration: { gap: spacing.sm, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, padding: spacing.sm }, integrationHeading: { flexDirection: "row", alignItems: "center", gap: spacing.sm }, integrationCopy: { flex: 1, gap: 2 }, integrationTitle: { color: colors.ink, fontSize: 13, fontWeight: "900" }, integrationHint: { color: colors.inkMuted, fontSize: 11 }, field: { gap: 5 }, fieldLabel: { color: colors.inkMuted, fontSize: 11, fontWeight: "800" }, input: { minHeight: 42, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.paper, paddingHorizontal: 11, color: colors.ink, fontSize: 14 }, multiline: { minHeight: 82, paddingTop: 10 }, imagesRow: { flexDirection: "row", gap: spacing.md }, imageControl: { flex: 1, alignItems: "center", gap: 7 }, logoPreview: { width: 78, height: 78, borderRadius: radius.sm, backgroundColor: colors.mist }, bannerPreview: { width: "100%", height: 78, borderRadius: radius.sm, backgroundColor: colors.mist }, imageButton: { minHeight: 34, flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, paddingHorizontal: 8 }, imageButtonText: { color: colors.ink, fontSize: 10, fontWeight: "800" }, paymentQrPanel: { gap: spacing.sm, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, padding: spacing.sm }, paymentQrCopy: { gap: 4 }, paymentQrImage: { width: 160, height: 160, alignSelf: "center" }, paymentQrActions: { flexDirection: "row", alignItems: "center", gap: spacing.md }, removeQr: { color: colors.danger, fontSize: 11, fontWeight: "800" }, saveButton: { minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: radius.sm, backgroundColor: colors.ink, marginTop: spacing.sm }, saveText: { color: colors.surface, fontWeight: "900" }, disabled: { opacity: 0.55 }, link: { color: colors.goldDark, fontWeight: "900" },
});
