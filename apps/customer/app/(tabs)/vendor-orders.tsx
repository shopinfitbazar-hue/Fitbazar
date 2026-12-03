import { useState } from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api } from "@/api/client";
import { useFeedback } from "@/components/FeedbackToast";
import { Screen } from "@/components/Screen";
import { colors, radius, spacing } from "@/styles/theme";
import { money, shortDate } from "@/utils/format";
import { optimizedImageUrl } from "@/utils/image";

type Status = "PENDING" | "RECEIVED" | "PACKED" | "HANDED_TO_DELIVERY" | "DELIVERED" | "CANCELLED" | "DISPUTED";
type VendorOrder = { id: string; orderNumber: string; status: Status; totalAmount: number; createdAt: string; customer: { name: string | null; phone?: string | null }; items: Array<{ id: string; quantity: number; product: { name: string; images: string[] } }> };
const filters: Array<{ label: string; value: string }> = [{ label: "All", value: "ALL" }, { label: "New", value: "PENDING" }, { label: "Accepted", value: "RECEIVED" }, { label: "Packed", value: "PACKED" }, { label: "In transit", value: "HANDED_TO_DELIVERY" }];
const nextStatus: Partial<Record<Status, { status: Status; label: string }>> = {
  PENDING: { status: "RECEIVED", label: "Accept order" },
  RECEIVED: { status: "PACKED", label: "Mark packed" },
  PACKED: { status: "HANDED_TO_DELIVERY", label: "Hand to delivery" },
};

export default function VendorOrdersScreen() {
  const [filter, setFilter] = useState("ALL");
  const client = useQueryClient();
  const showFeedback = useFeedback();
  const orders = useQuery({
    queryKey: ["vendor-orders", filter],
    queryFn: () => api.get<{ orders: VendorOrder[] }>(`/api/vendor/orders?status=${filter}&page=1&pageSize=50`),
    refetchInterval: 45_000,
  });
  const update = useMutation({
    mutationFn: ({ id, status }: { id: string; status: Status }) => api.patch<{ order: { id: string; status: Status } }>(`/api/vendor/orders/${encodeURIComponent(id)}/status`, { status }),
    onSuccess: async () => {
      showFeedback("Order status updated.", "success");
      await client.invalidateQueries({ queryKey: ["vendor-orders"] });
      await client.invalidateQueries({ queryKey: ["vendor-dashboard"] });
    },
    onError: (error) => showFeedback(error instanceof Error ? error.message : "Could not update order.", "error"),
  });

  return <Screen refreshing={orders.isRefetching} onRefresh={() => void orders.refetch()} contentStyle={styles.screen}>
    <View><Text style={styles.eyebrow}>VENDOR WORKSPACE</Text><Text accessibilityRole="header" style={styles.title}>Orders</Text><Text style={styles.subtitle}>Review each order and move it forward.</Text></View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>{filters.map((item) => <Pressable key={item.value} accessibilityRole="button" accessibilityState={{ selected: filter === item.value }} onPress={() => setFilter(item.value)} style={[styles.filter, filter === item.value && styles.filterSelected]}><Text style={[styles.filterText, filter === item.value && styles.filterTextSelected]}>{item.label}</Text></Pressable>)}</ScrollView>
    {orders.isLoading && !orders.data ? <ActivityIndicator color={colors.goldDark}/> : null}
    {orders.isError ? <View style={styles.empty}><Text style={styles.emptyTitle}>Orders could not load</Text><Text style={styles.subtitle}>{orders.error instanceof Error ? orders.error.message : "Check your connection and retry."}</Text><Pressable onPress={() => void orders.refetch()}><Text style={styles.link}>Try again</Text></Pressable></View> : null}
    {orders.data?.orders.length ? orders.data.orders.map((order) => <OrderCard key={order.id} order={order} updating={update.isPending && update.variables?.id === order.id} onUpdate={(status) => update.mutate({ id: order.id, status })}/>) : orders.data ? <View style={styles.empty}><Ionicons name="receipt-outline" size={26} color={colors.goldDark}/><Text style={styles.emptyTitle}>No orders here yet</Text><Text style={styles.subtitle}>New customer orders will show up in this list.</Text></View> : null}
  </Screen>;
}

function OrderCard({ order, updating, onUpdate }: { order: VendorOrder; updating: boolean; onUpdate: (status: Status) => void }) {
  const action = nextStatus[order.status];
  return <View style={styles.card}>
    <View style={styles.orderHeading}><View style={styles.orderTitle}><Text style={styles.orderNumber}>{order.orderNumber}</Text><Text style={styles.subtitle}>{shortDate(order.createdAt)} · {order.customer.name || "Customer"}</Text></View><View style={styles.statusPill}><Text style={styles.statusText}>{order.status.replaceAll("_", " ")}</Text></View></View>
    {order.items.map((item) => {
      const image = item.product.images[0] ? optimizedImageUrl(item.product.images[0], 120) : null;
      return <View key={item.id} style={styles.itemRow}>{image ? <Image source={{ uri: image }} style={styles.thumb}/> : <View style={styles.thumbPlaceholder}><Ionicons name="shirt-outline" size={18} color={colors.inkMuted}/></View>}<Text numberOfLines={2} style={styles.itemName}>{item.product.name}</Text><Text style={styles.quantity}>×{item.quantity}</Text></View>;
    })}
    <View style={styles.cardFooter}><View><Text style={styles.subtitle}>Order total</Text><Text style={styles.total}>{money(order.totalAmount)}</Text></View>{action ? <Pressable accessibilityRole="button" disabled={updating} onPress={() => onUpdate(action.status)} style={[styles.actionButton, updating && styles.disabled]}><Text style={styles.actionText}>{updating ? "Updating..." : action.label}</Text><Ionicons name="arrow-forward" size={16} color={colors.ink}/></Pressable> : <Text style={styles.subtitle}>No action needed</Text>}</View>
  </View>;
}

const styles = StyleSheet.create({
  screen: { paddingTop: spacing.sm },
  eyebrow: { color: colors.goldDark, fontSize: 10, fontWeight: "900", letterSpacing: 1 },
  title: { color: colors.ink, fontSize: 27, fontWeight: "900" },
  subtitle: { color: colors.inkMuted, fontSize: 12, lineHeight: 18 },
  filters: { flexDirection: "row", gap: 6, paddingVertical: 2 },
  filter: { minHeight: 36, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line, borderRadius: 18, backgroundColor: colors.surface, paddingHorizontal: 12 },
  filterSelected: { borderColor: colors.ink, backgroundColor: colors.ink },
  filterText: { color: colors.ink, fontSize: 11, fontWeight: "800" },
  filterTextSelected: { color: colors.surface },
  card: { gap: spacing.md, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, padding: spacing.md },
  orderHeading: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: spacing.sm },
  orderTitle: { flex: 1, gap: 4 },
  orderNumber: { color: colors.ink, fontSize: 14, fontWeight: "900" },
  statusPill: { maxWidth: 120, borderRadius: 12, backgroundColor: "#f6eddc", paddingHorizontal: 9, paddingVertical: 5 },
  statusText: { color: colors.goldDark, fontSize: 9, fontWeight: "900" },
  itemRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  thumb: { width: 42, height: 52, borderRadius: radius.sm, backgroundColor: colors.mist },
  thumbPlaceholder: { width: 42, height: 52, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, backgroundColor: colors.mist },
  itemName: { flex: 1, color: colors.ink, fontSize: 12, fontWeight: "700" },
  quantity: { color: colors.inkMuted, fontSize: 12, fontWeight: "800" },
  cardFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: colors.line, paddingTop: spacing.sm },
  total: { color: colors.ink, fontSize: 16, fontWeight: "900" },
  actionButton: { minHeight: 42, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radius.sm, backgroundColor: colors.gold, paddingHorizontal: 12 },
  actionText: { color: colors.ink, fontSize: 12, fontWeight: "900" },
  disabled: { opacity: 0.6 },
  empty: { alignItems: "center", gap: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surface, padding: spacing.xl },
  emptyTitle: { color: colors.ink, fontSize: 16, fontWeight: "900" },
  link: { color: colors.goldDark, fontWeight: "900" },
});
