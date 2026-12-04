import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { ComponentProps } from "react";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { colors, radius, spacing } from "@/styles/theme";
import { money, shortDate } from "@/utils/format";
import { optimizedImageUrl } from "@/utils/image";
import { useVendorGuard } from "@/hooks/useVendorGuard";

type VendorOrder = {
  id: string;
  orderNumber: string;
  totalAmount: number;
  status: string;
  createdAt: string;
  customer: { name: string | null };
  items: Array<{ product: { name: string; images: string[] } }>;
};
type VendorDashboardData = {
  vendor: { id: string; shopName: string; slug: string; isApproved: boolean; isSuspended: boolean };
  stats: { todaysRevenue: number; ordersToday: number; pendingOrders: number; avgRating: number };
  recentOrders: VendorOrder[];
  lowStock: Array<{ id: string; name: string; images: string[]; stock: number }>;
};

export default function VendorHomeScreen() {
  const hasVendorAccess = useVendorGuard();
  const dashboard = useQuery({
    queryKey: ["vendor-dashboard"],
    queryFn: () => api.get<VendorDashboardData>("/api/vendor/stats"),
    refetchInterval: 60_000,
    enabled: hasVendorAccess,
  });
  const data = dashboard.data;

  if (!hasVendorAccess) return <Screen><ActivityIndicator color={colors.goldDark}/></Screen>;

  return (
    <Screen refreshing={dashboard.isRefetching} onRefresh={() => void dashboard.refetch()} contentStyle={styles.screen}>
      <View style={styles.hero}>
        <View style={styles.heroTop}><Text style={styles.eyebrow}>FIT BAZAR · VENDOR</Text><Ionicons name="storefront-outline" size={22} color={colors.gold}/></View>
        <Text accessibilityRole="header" style={styles.shopName}>{data?.vendor.shopName || "Your shop"}</Text>
        <Text style={styles.heroCopy}>{data?.vendor.isApproved ? "Your shop is open. Keep orders moving." : "Your shop is awaiting approval."}</Text>
        {data?.vendor.isApproved ? null : <Text style={styles.pending}>Products stay hidden until the FitBazar team approves your shop.</Text>}
      </View>

      {dashboard.isLoading && !data ? <ActivityIndicator color={colors.goldDark}/> : null}
      {dashboard.isError ? <View style={styles.notice}><Text style={styles.noticeText}>{dashboard.error instanceof Error ? dashboard.error.message : "Could not load your shop."}</Text><Pressable onPress={() => void dashboard.refetch()}><Text style={styles.link}>Try again</Text></Pressable></View> : null}

      <View style={styles.stats}>
        <Metric label="Today’s sales" value={money(data?.stats.todaysRevenue)} icon="cash-outline"/>
        <Metric label="Orders today" value={String(data?.stats.ordersToday ?? 0)} icon="receipt-outline"/>
        <Metric label="Need attention" value={String(data?.stats.pendingOrders ?? 0)} icon="time-outline"/>
        <Metric label="Shop rating" value={`${Number(data?.stats.avgRating ?? 0).toFixed(1)} / 5`} icon="star-outline"/>
      </View>

      <Pressable accessibilityRole="button" onPress={() => router.push("/(tabs)/vendor-orders")} style={styles.action}>
        <View style={styles.actionIcon}><Ionicons name="arrow-forward" size={19} color={colors.ink}/></View>
        <View style={styles.actionText}><Text style={styles.actionTitle}>Open orders</Text><Text style={styles.actionSubtitle}>{data?.stats.pendingOrders ?? 0} waiting for your response</Text></View>
        <Ionicons name="chevron-forward" size={19} color={colors.gold}/>
      </Pressable>

      <View style={styles.sectionHead}><Text style={styles.sectionTitle}>Recent orders</Text><Pressable onPress={() => router.push("/(tabs)/vendor-orders")}><Text style={styles.link}>See all</Text></Pressable></View>
      <View style={styles.list}>
        {data?.recentOrders?.length ? data.recentOrders.slice(0, 4).map((order) => <OrderRow key={order.id} order={order}/>) : <Text style={styles.muted}>New orders will appear here.</Text>}
      </View>

      <View style={styles.sectionHead}><Text style={styles.sectionTitle}>Stock to check</Text><Pressable onPress={() => router.push("/(tabs)/vendor-products")}><Text style={styles.link}>Inventory</Text></Pressable></View>
      <View style={styles.list}>
        {data?.lowStock?.length ? data.lowStock.map((product) => {
          const image = product.images[0] ? optimizedImageUrl(product.images[0], 120) : null;
          return <View key={product.id} style={styles.productRow}>
            {image ? <Image alt={product.name} source={{ uri: image }} style={styles.thumb}/> : <View style={styles.thumbPlaceholder}><Ionicons name="shirt-outline" size={18} color={colors.inkMuted}/></View>}
            <Text numberOfLines={2} style={styles.rowTitle}>{product.name}</Text><Text style={styles.stock}>{product.stock} left</Text>
          </View>;
        }) : <Text style={styles.muted}>No low-stock items right now.</Text>}
      </View>
    </Screen>
  );
}

function Metric({ label, value, icon }: { label: string; value: string; icon: ComponentProps<typeof Ionicons>["name"] }) {
  return <View style={styles.metric}><Ionicons name={icon} size={19} color={colors.goldDark}/><Text style={styles.metricValue} numberOfLines={1}>{value}</Text><Text style={styles.metricLabel}>{label}</Text></View>;
}

function OrderRow({ order }: { order: VendorOrder }) {
  const firstImage = order.items[0]?.product.images[0];
  const image = firstImage ? optimizedImageUrl(firstImage, 120) : null;
  return <View style={styles.orderRow}>
    {image ? <Image alt={order.orderNumber} source={{ uri: image }} style={styles.thumb}/> : <View style={styles.thumbPlaceholder}><Ionicons name="bag-outline" size={18} color={colors.inkMuted}/></View>}
    <View style={styles.rowBody}><Text style={styles.rowTitle} numberOfLines={1}>{order.orderNumber}</Text><Text style={styles.muted} numberOfLines={1}>{order.customer.name || "Customer"} · {shortDate(order.createdAt)}</Text></View>
    <View style={styles.rowEnd}><Text style={styles.rowPrice}>{money(order.totalAmount)}</Text><Text style={styles.status}>{order.status.replaceAll("_", " ")}</Text></View>
  </View>;
}

const styles = StyleSheet.create({
  screen: { paddingTop: spacing.sm },
  hero: { gap: spacing.xs, borderRadius: radius.md, backgroundColor: colors.ink, padding: spacing.lg },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  eyebrow: { color: colors.gold, fontSize: 11, fontWeight: "900", letterSpacing: 1 },
  shopName: { color: colors.surface, fontSize: 25, fontWeight: "900" },
  heroCopy: { color: colors.surface, fontSize: 13 },
  pending: { color: "#f2dcb5", fontSize: 12, lineHeight: 18 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  metric: { width: "48%", minHeight: 92, gap: 5, justifyContent: "center", borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, padding: spacing.md },
  metricValue: { color: colors.ink, fontSize: 19, fontWeight: "900" },
  metricLabel: { color: colors.inkMuted, fontSize: 11, fontWeight: "700" },
  action: { minHeight: 72, flexDirection: "row", alignItems: "center", gap: spacing.md, borderRadius: radius.md, backgroundColor: "#f4d79d", padding: spacing.md },
  actionIcon: { width: 38, height: 38, alignItems: "center", justifyContent: "center", borderRadius: 19, backgroundColor: colors.gold },
  actionText: { flex: 1, gap: 2 },
  actionTitle: { color: colors.ink, fontSize: 15, fontWeight: "900" },
  actionSubtitle: { color: colors.inkMuted, fontSize: 12 },
  sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: spacing.sm },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: "900" },
  link: { color: colors.goldDark, fontWeight: "900" },
  list: { overflow: "hidden", borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, paddingHorizontal: spacing.md },
  orderRow: { minHeight: 70, flexDirection: "row", alignItems: "center", gap: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.line, paddingVertical: spacing.sm },
  productRow: { minHeight: 62, flexDirection: "row", alignItems: "center", gap: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.line, paddingVertical: spacing.sm },
  thumb: { width: 42, height: 52, borderRadius: radius.sm, backgroundColor: colors.mist },
  thumbPlaceholder: { width: 42, height: 52, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, backgroundColor: colors.mist },
  rowBody: { flex: 1, gap: 4 },
  rowTitle: { flex: 1, color: colors.ink, fontSize: 13, fontWeight: "800" },
  rowEnd: { alignItems: "flex-end", gap: 4 },
  rowPrice: { color: colors.ink, fontSize: 12, fontWeight: "900" },
  status: { color: colors.goldDark, fontSize: 9, fontWeight: "800" },
  stock: { color: colors.danger, fontSize: 11, fontWeight: "900" },
  muted: { color: colors.inkMuted, fontSize: 12, paddingVertical: spacing.md },
  notice: { gap: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: spacing.md },
  noticeText: { color: colors.danger, lineHeight: 20 },
});
