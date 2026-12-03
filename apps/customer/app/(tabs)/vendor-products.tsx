import { ActivityIndicator, Image, StyleSheet, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { colors, radius, spacing } from "@/styles/theme";
import { money } from "@/utils/format";
import { optimizedImageUrl } from "@/utils/image";

type VendorProduct = { id: string; name: string; price: number; stock: number; isActive: boolean; status: string; images: string[]; category: string };

export default function VendorProductsScreen() {
  const products = useQuery({
    queryKey: ["vendor-products"],
    queryFn: () => api.get<{ products: VendorProduct[] }>("/api/vendor/products?page=1&pageSize=50"),
  });

  return <Screen refreshing={products.isRefetching} onRefresh={() => void products.refetch()} contentStyle={styles.screen}>
    <View><Text style={styles.eyebrow}>VENDOR WORKSPACE</Text><Text accessibilityRole="header" style={styles.title}>Products</Text><Text style={styles.subtitle}>Your live catalog and stock, synced with FitBazar.</Text></View>
    {products.isLoading && !products.data ? <ActivityIndicator color={colors.goldDark}/> : null}
    {products.isError ? <View style={styles.empty}><Text style={styles.emptyTitle}>Products could not load</Text><Text style={styles.subtitle}>{products.error instanceof Error ? products.error.message : "Check your connection and retry."}</Text></View> : null}
    {products.data?.products.length ? products.data.products.map((product) => {
      const image = product.images[0] ? optimizedImageUrl(product.images[0], 180) : null;
      return <View key={product.id} style={styles.card}>
        {image ? <Image source={{ uri: image }} style={styles.image}/> : <View style={[styles.image, styles.placeholder]}><Ionicons name="shirt-outline" size={24} color={colors.inkMuted}/></View>}
        <View style={styles.details}><Text numberOfLines={2} style={styles.name}>{product.name}</Text><Text style={styles.meta}>{product.category}</Text><Text style={styles.price}>{money(product.price)}</Text><View style={styles.footer}><Text style={[styles.stock, product.stock <= 5 && styles.lowStock]}>{product.stock} in stock</Text><Text style={product.isActive ? styles.live : styles.draft}>{product.isActive ? "LIVE" : product.status || "DRAFT"}</Text></View></View>
      </View>;
    }) : products.data ? <View style={styles.empty}><Ionicons name="pricetag-outline" size={26} color={colors.goldDark}/><Text style={styles.emptyTitle}>No products yet</Text><Text style={styles.subtitle}>Products you add in your FitBazar vendor workspace will appear here.</Text></View> : null}
  </Screen>;
}

const styles = StyleSheet.create({
  screen: { paddingTop: spacing.sm },
  eyebrow: { color: colors.goldDark, fontSize: 10, fontWeight: "900", letterSpacing: 1 },
  title: { color: colors.ink, fontSize: 27, fontWeight: "900" },
  subtitle: { color: colors.inkMuted, fontSize: 12, lineHeight: 18 },
  card: { minHeight: 112, flexDirection: "row", gap: spacing.md, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, padding: spacing.sm },
  image: { width: 82, height: 96, borderRadius: radius.sm, backgroundColor: colors.mist },
  placeholder: { alignItems: "center", justifyContent: "center" },
  details: { flex: 1, justifyContent: "center", gap: 4 },
  name: { color: colors.ink, fontSize: 14, fontWeight: "900" },
  meta: { color: colors.inkMuted, fontSize: 11 },
  price: { color: colors.ink, fontSize: 14, fontWeight: "800" },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  stock: { color: colors.inkMuted, fontSize: 11, fontWeight: "800" },
  lowStock: { color: colors.danger },
  live: { color: colors.success, fontSize: 9, fontWeight: "900" },
  draft: { color: colors.goldDark, fontSize: 9, fontWeight: "900" },
  empty: { alignItems: "center", gap: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surface, padding: spacing.xl },
  emptyTitle: { color: colors.ink, fontSize: 16, fontWeight: "900" },
});
