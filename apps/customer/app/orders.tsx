import { useMemo, useState } from "react";
import { ActivityIndicator, Image, TextInput, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { OrderDto, OrderStatus } from "@fitbazar/shared-types";
import { api } from "@/api/client";
import { EmptyState } from "@/components/EmptyState";
import { useFeedback } from "@/components/FeedbackToast";
import { PrimaryButton } from "@/components/PrimaryButton";
import { Screen } from "@/components/Screen";
import { useAuthStore } from "@/state/auth";
import { shareOrderInvoice } from "@/services/invoices";
import { colors, radius, spacing } from "@/styles/theme";
import { money, shortDate } from "@/utils/format";

type OrderFilter = "ACTIVE" | "DELIVERED" | "CANCELLED";

const statusSteps: Array<{ status: OrderStatus; label: string }> = [
  { status: "PENDING", label: "Placed" },
  { status: "RECEIVED", label: "Accepted" },
  { status: "PACKED", label: "Packed" },
  { status: "HANDED_TO_DELIVERY", label: "Shipped" },
  { status: "DELIVERED", label: "Delivered" },
];

function matchesFilter(order: OrderDto, filter: OrderFilter) {
  if (filter === "DELIVERED") return order.status === "DELIVERED";
  if (filter === "CANCELLED") return order.status === "CANCELLED" || order.status === "DISPUTED";
  return !["DELIVERED", "CANCELLED"].includes(order.status);
}

function OrderTimeline({ order }: { order: OrderDto }) {
  if (order.status === "CANCELLATION_REVIEW") {
    return <View style={styles.reviewNotice}><ActivityIndicator size="small" color={colors.goldDark}/><Text style={styles.reviewText}>The shop requested a cancellation. FitBazar is reviewing it; your order is not cancelled yet.</Text></View>;
  }
  const current = statusSteps.findIndex((step) => step.status === order.status);
  if (current < 0) {
    const cancellation = order.statusHistory?.find((event) => event.action === "CANCELLATION_APPROVED" || event.action === "ADMIN_CANCELLED");
    return <View style={styles.reviewNotice}><Text style={styles.cancelled}>Order cancelled</Text>{cancellation?.reason ? <Text style={styles.reviewText}>Reason: {cancellation.reason}</Text> : null}{order.paymentStatus === "REFUND_PENDING" ? <Text style={styles.reviewText}>Refund processing is pending.</Text> : null}</View>;
  }

  return (
    <View style={styles.timeline}>
      {statusSteps.map((step, index) => (
        <View key={step.status} style={styles.timelineStep}>
          <View style={[styles.timelineDot, index <= current && styles.timelineDotActive]} />
          <Text numberOfLines={1} style={[styles.timelineLabel, index <= current && styles.timelineLabelActive]}>{step.label}</Text>
        </View>
      ))}
      <View style={styles.timelineLine} />
      <View style={[styles.timelineProgress, { width: `${Math.max(0, current) * 25}%` }]} />
    </View>
  );
}

function ShopPayment({ order }: {order:OrderDto}) {
  const [open,setOpen] = useState(false);
  const [reference,setReference] = useState("");
  const path = "/api/orders/"+encodeURIComponent(order.id)+"/shop-qr";
  const qr = useQuery({queryKey:["shop-qr",order.id],queryFn:()=>api.get<{eligible:boolean;image:string|null;reference:string|null}>(path),enabled:open,gcTime:0});
  const send = useMutation({mutationFn:()=>api.post(path,{reference}),onSuccess:()=>qr.refetch()});
  return <View style={{gap:8}}>
    <Pressable accessibilityRole="button" onPress={()=>setOpen(!open)} style={styles.actionButton}><Ionicons name="qr-code-outline" size={18}/><Text style={styles.actionText}>Shop payment QR</Text></Pressable>
    {open && <>{qr.isFetching && <ActivityIndicator/>}{qr.data?.image && <><Image alt="Payment QR for this shop and order" accessibilityLabel="Payment QR for this shop and order" source={{uri:qr.data.image}} resizeMode="contain" style={{width:"100%",height:220}}/><Text>Check the shop name and amount in your bank app.</Text></>}
    {qr.data?.reference ? <Text>Submitted reference: {qr.data.reference}</Text> : qr.data?.image ? <><TextInput accessibilityLabel="Bank transaction reference" placeholder="Bank transaction reference" maxLength={64} value={reference} onChangeText={setReference} style={styles.actionButton}/><PrimaryButton disabled={send.isPending || send.isSuccess || reference.trim().length<4} onPress={()=>send.mutate()}>Attach reference</PrimaryButton></> : null}
    {(qr.error || send.error) && <Text accessibilityRole="alert">{(qr.error || send.error)?.message}</Text>}</>}
  </View>;
}

function VendorQrPayment({ order }: { order: OrderDto }) {
  const image = order.paymentVendor?.paymentQr;
  return <View style={styles.shopPaymentBox}>
    <View style={styles.shopPaymentHeading}><Ionicons name="qr-code-outline" size={17} color={colors.goldDark}/><Text style={styles.shopPaymentTitle}>Shop QR payment · {order.paymentStatus}</Text></View>
    {image ? <Image alt={`${order.vendor?.shopName || "Shop"} payment QR`} accessibilityLabel={`${order.vendor?.shopName || "Shop"} payment QR`} source={{ uri: image }} resizeMode="contain" style={styles.shopPaymentQr}/> : <Text style={styles.date}>Payment QR is not available. Contact FitBazar support.</Text>}
    <Text style={styles.date}>Transfer reference: {order.paymentReference || "Not provided"}</Text>
    <Text style={styles.date}>{order.paymentStatus === "PAID" ? "The shop verified your payment." : "The shop will verify the transfer before dispatch."}</Text>
  </View>;
}

export default function OrdersScreen() {
  const user = useAuthStore((state) => state.user);
  const showFeedback = useFeedback();
  const [filter, setFilter] = useState<OrderFilter>("ACTIVE");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const orders = useQuery({
    queryKey: ["mobile-orders", user?.id],
    queryFn: () => api.mobileOrders({ pageSize: 50 }),
    enabled: Boolean(user),
    refetchInterval: 30_000,
  });
  const emailBill = useMutation({
    mutationFn: (orderId: string) => api.emailMobileOrderBill(orderId),
    onSuccess: (response) => showFeedback(response.alreadySent ? "Your invoice has already been emailed." : "Invoice sent to your email.", "success"),
    onError: (error) => showFeedback(error instanceof Error ? error.message : "Invoice is unavailable.", "error"),
  });
  const download = useMutation({
    mutationFn: (order: OrderDto) => {
      if (!order.invoice) throw new Error("An invoice has not been issued.");
      return shareOrderInvoice(order.id, order.invoice.invoiceNumber);
    },
    onError: (error) => showFeedback(error.message, "error"),
  });
  const filteredOrders = useMemo(() => (orders.data?.orders ?? []).filter((order) => matchesFilter(order, filter)), [filter, orders.data]);

  async function refresh() {
    setIsRefreshing(true);
    await orders.refetch();
    setIsRefreshing(false);
  }

  if (!user) {
    return (
      <Screen>
        <EmptyState title="Login to track orders" message="Order tracking is available after you sign in." />
        <PrimaryButton onPress={() => router.push("/login")}>Login</PrimaryButton>
      </Screen>
    );
  }

  return (
    <Screen contentStyle={styles.screen} onRefresh={() => void refresh()} refreshing={isRefreshing}>
      <Text style={styles.title}>Orders</Text>
      <View accessibilityRole="tablist" style={styles.filters}>
        {(["ACTIVE", "DELIVERED", "CANCELLED"] as const).map((value) => (
          <Pressable accessibilityRole="tab" accessibilityState={{ selected: filter === value }} key={value} onPress={() => setFilter(value)} style={[styles.filter, filter === value && styles.filterActive]}>
            <Text style={[styles.filterText, filter === value && styles.filterTextActive]}>{value[0] + value.slice(1).toLowerCase()}</Text>
          </Pressable>
        ))}
      </View>

      {orders.isLoading ? <ActivityIndicator color={colors.gold} /> : null}

      {filteredOrders.length ? (
        <View style={styles.list}>
          {filteredOrders.map((order) => (
            <View key={order.id} style={styles.card}>
              <View style={styles.row}>
                <Text style={styles.number}>{order.orderNumber}</Text>
                <Text style={[styles.status, order.status === "CANCELLED" && styles.cancelled]}>{order.status === "PENDING" ? "Pending vendor approval" : order.status === "RECEIVED" ? "Order confirmed" : order.status.replaceAll("_", " ")}</Text>
              </View>
              <Text style={styles.vendor}>{order.vendor?.shopName || "FitBazar vendor"}</Text>
              <OrderTimeline order={order} />
              {order.paymentMethod === "SHOP_QR" ? <VendorQrPayment order={order}/> : order.shopQr ? <ShopPayment order={order} /> : null}
              <View style={styles.row}>
                <Text style={styles.date}>{shortDate(order.createdAt)} · {order.paymentMethod}</Text>
                <Text style={styles.amount}>{money(order.totalAmount)}</Text>
              </View>
              <View style={styles.actions}>
                {order.invoice && <Pressable accessibilityRole="button" disabled={download.isPending} onPress={() => download.mutate(order)} style={styles.actionButton}>
                  <Ionicons name="download-outline" size={17} color={colors.ink} />
                  <Text style={styles.actionText}>{download.isPending && download.variables?.id === order.id ? "Preparing PDF..." : "Save invoice PDF"}</Text>
                </Pressable>}
                {order.invoice && <Pressable accessibilityRole="button" disabled={emailBill.isPending} onPress={() => emailBill.mutate(order.id)} style={styles.actionButton}>
                  <Ionicons name="document-text-outline" size={17} color={colors.ink} />
                  <Text style={styles.actionText}>Email invoice</Text>
                </Pressable>}
                <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/support", params: { orderNumber: order.orderNumber } })} style={styles.actionButton}>
                  <Ionicons name="help-circle-outline" size={17} color={colors.ink} />
                  <Text style={styles.actionText}>{order.status === "DELIVERED" ? "Return / help" : "Get help"}</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      ) : !orders.isLoading ? (
        <EmptyState title={`No ${filter.toLowerCase()} orders`} message="Orders in this status will appear here automatically." />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { paddingTop: spacing.sm },
  title: { color: colors.ink, fontSize: 26, fontWeight: "900" },
  filters: { flexDirection: "row", gap: spacing.sm },
  filter: { flex: 1, minHeight: 38, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface },
  filterActive: { borderColor: colors.ink, backgroundColor: colors.ink },
  filterText: { color: colors.ink, fontSize: 12, fontWeight: "800" },
  filterTextActive: { color: colors.surface },
  list: { gap: spacing.md },
  card: { gap: spacing.sm, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, padding: spacing.lg },
  row: { minHeight: 24, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
  number: { flex: 1, color: colors.ink, fontWeight: "900" },
  status: { flexShrink: 1, color: colors.success, fontSize: 11, fontWeight: "900", textAlign: "right" },
  cancelled: { color: colors.danger, fontSize: 12, fontWeight: "800" },
  reviewNotice: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 7, borderRadius: radius.sm, backgroundColor: colors.mist, padding: spacing.sm },
  reviewText: { flex: 1, color: colors.inkMuted, fontSize: 11, lineHeight: 16 },
  vendor: { color: colors.inkMuted },
  date: { flex: 1, color: colors.inkMuted, fontSize: 12 },
  amount: { color: colors.ink, fontSize: 16, fontWeight: "900" },
  timeline: { position: "relative", flexDirection: "row", justifyContent: "space-between", paddingTop: spacing.xs },
  timelineStep: { zIndex: 2, width: "20%", alignItems: "center", gap: 5 },
  timelineDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: colors.line, backgroundColor: colors.surface },
  timelineDotActive: { borderColor: colors.goldDark, backgroundColor: colors.gold },
  timelineLabel: { width: "100%", color: colors.inkMuted, fontSize: 8, textAlign: "center" },
  timelineLabelActive: { color: colors.ink, fontWeight: "800" },
  timelineLine: { position: "absolute", top: 8, left: "10%", right: "10%", height: 2, backgroundColor: colors.line },
  timelineProgress: { position: "absolute", top: 8, left: "10%", height: 2, maxWidth: "80%", backgroundColor: colors.goldDark },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: spacing.sm },
  shopPaymentBox: { gap: spacing.sm, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.mist, padding: spacing.sm },
  shopPaymentHeading: { flexDirection: "row", alignItems: "center", gap: 6 },
  shopPaymentTitle: { color: colors.ink, fontSize: 12, fontWeight: "900" },
  shopPaymentQr: { width: 190, height: 190, alignSelf: "center", backgroundColor: colors.surface },
  actionButton: { minHeight: 34, flexDirection: "row", alignItems: "center", gap: spacing.xs, borderRadius: radius.sm, backgroundColor: colors.mist, paddingHorizontal: spacing.md },
  actionText: { color: colors.ink, fontSize: 11, fontWeight: "800" },
});
