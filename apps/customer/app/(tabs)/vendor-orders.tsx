import { useState } from "react";
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import Ionicons from "@expo/vector-icons/Ionicons";
import { API_BASE_URL, api, readAccessToken } from "@/api/client";
import { useFeedback } from "@/components/FeedbackToast";
import { Screen } from "@/components/Screen";
import { pickShopQrImage } from "@/services/uploads";
import { shareOrderInvoice } from "@/services/invoices";
import { useAuthStore } from "@/state/auth";
import { colors, radius, spacing } from "@/styles/theme";
import { money, shortDate } from "@/utils/format";
import { optimizedImageUrl } from "@/utils/image";
import { useVendorGuard } from "@/hooks/useVendorGuard";

type Status = "PENDING" | "RECEIVED" | "PACKED" | "HANDED_TO_DELIVERY" | "DELIVERED" | "CANCELLATION_REVIEW" | "CANCELLED" | "DISPUTED";
type VendorOrder = { id: string; orderNumber: string; status: Status; totalAmount: number; createdAt: string; paymentMethod: string; paymentStatus: string; paymentReference?: string | null; invoice?: { invoiceNumber: string } | null; deliveryAddress?: { additionalDetails?: string; deliveryInstructions?: string; line1?: string; district?: string; zone?: string; pincode?: string }; customer: { name: string | null; phone?: string | null; email?: string | null }; items: Array<{ id: string; quantity: number; product: { name: string; images: string[] } }> };
const filters: Array<{ label: string; value: string }> = [{ label: "All", value: "ALL" }, { label: "New", value: "PENDING" }, { label: "Review", value: "CANCELLATION_REVIEW" }, { label: "Accepted", value: "RECEIVED" }, { label: "Packed", value: "PACKED" }, { label: "In transit", value: "HANDED_TO_DELIVERY" }];
const declineReasons = [
  { value: "PRODUCT_OUT_OF_STOCK", label: "Product out of stock" },
  { value: "PRODUCT_UNAVAILABLE", label: "Product unavailable" },
  { value: "INCORRECT_LISTING", label: "Incorrect product listing" },
  { value: "UNABLE_TO_FULFIL", label: "Unable to fulfil" },
  { value: "DELIVERY_UNAVAILABLE", label: "Delivery unavailable" },
  { value: "OTHER", label: "Other" },
] as const;
const nextStatus: Partial<Record<Status, { status: Status; label: string }>> = {
  PENDING: { status: "RECEIVED", label: "Accept order" },
  RECEIVED: { status: "PACKED", label: "Mark packed" },
  PACKED: { status: "HANDED_TO_DELIVERY", label: "Hand to delivery" },
};

export default function VendorOrdersScreen() {
  const hasVendorAccess = useVendorGuard();
  const userId = useAuthStore((state) => state.user?.id);
  const [filter, setFilter] = useState("ALL");
  const [declineTarget, setDeclineTarget] = useState<VendorOrder | null>(null);
  const [declineReasonCode, setDeclineReasonCode] = useState<(typeof declineReasons)[number]["value"]>("PRODUCT_OUT_OF_STOCK");
  const [declineNote, setDeclineNote] = useState("");
  const client = useQueryClient();
  const showFeedback = useFeedback();
  const orders = useQuery({
    queryKey: ["vendor-orders", userId, filter],
    queryFn: () => api.get<{ orders: VendorOrder[] }>(`/api/vendor/orders?status=${filter}&page=1&pageSize=50`),
    refetchInterval: 45_000,
    enabled: hasVendorAccess,
  });
  const update = useMutation({
    mutationFn: (input: { id: string; status?: Status; action?: "DECLINE"; reasonCode?: string; reason?: string }) => api.patch<{ order: { id: string; status: Status } }>(`/api/vendor/orders/${encodeURIComponent(input.id)}/status`, input),
    onSuccess: async (_data, variables) => {
      showFeedback(variables.action === "DECLINE" ? "Decline request sent for admin review." : "Order status updated.", "success");
      setDeclineTarget(null);
      setDeclineNote("");
      await client.invalidateQueries({ queryKey: ["vendor-orders"] });
      await client.invalidateQueries({ queryKey: ["vendor-dashboard"] });
    },
    onError: (error) => showFeedback(error instanceof Error ? error.message : "Could not update order.", "error"),
  });
  const verifyPayment = useMutation({
    mutationFn: (id: string) => api.patch<{ success: true; paymentStatus: string }>(`/api/vendor/orders/${encodeURIComponent(id)}/payment`, { verified: true }),
    onSuccess: async () => {
      showFeedback("Payment marked verified. The customer has been notified.", "success");
      await client.invalidateQueries({ queryKey: ["vendor-orders"] });
    },
    onError: (error) => showFeedback(error instanceof Error ? error.message : "Could not verify this payment.", "error"),
  });

  if (!hasVendorAccess) return <Screen><ActivityIndicator color={colors.goldDark}/></Screen>;

  return <Screen refreshing={orders.isRefetching} onRefresh={() => void orders.refetch()} contentStyle={styles.screen}>
    <View><Text style={styles.eyebrow}>VENDOR WORKSPACE</Text><Text accessibilityRole="header" style={styles.title}>Orders</Text><Text style={styles.subtitle}>Review each order and move it forward.</Text></View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>{filters.map((item) => <Pressable key={item.value} accessibilityRole="button" accessibilityState={{ selected: filter === item.value }} onPress={() => setFilter(item.value)} style={[styles.filter, filter === item.value && styles.filterSelected]}><Text style={[styles.filterText, filter === item.value && styles.filterTextSelected]}>{item.label}</Text></Pressable>)}</ScrollView>
    {orders.isLoading && !orders.data ? <ActivityIndicator color={colors.goldDark}/> : null}
    {orders.isError ? <View style={styles.empty}><Text style={styles.emptyTitle}>Orders could not load</Text><Text style={styles.subtitle}>{orders.error instanceof Error ? orders.error.message : "Check your connection and retry."}</Text><Pressable onPress={() => void orders.refetch()}><Text style={styles.link}>Try again</Text></Pressable></View> : null}
    {orders.data?.orders.length ? orders.data.orders.map((order) => <OrderCard key={order.id} order={order} updating={update.isPending && update.variables?.id === order.id} verifying={verifyPayment.isPending && verifyPayment.variables === order.id} onUpdate={(status) => update.mutate({ id: order.id, status })} onDecline={() => { setDeclineTarget(order); setDeclineReasonCode("PRODUCT_OUT_OF_STOCK"); setDeclineNote(""); }} onVerifyPayment={() => Alert.alert("Verify shop payment", "Only confirm after the transfer reference is visible in your bank or wallet account.", [{ text: "Cancel", style: "cancel" }, { text: "I verified the transfer", onPress: () => verifyPayment.mutate(order.id) }])}/>) : orders.data ? <View style={styles.empty}><Ionicons name="receipt-outline" size={26} color={colors.goldDark}/><Text style={styles.emptyTitle}>No orders here yet</Text><Text style={styles.subtitle}>New customer orders will show up in this list.</Text></View> : null}
    <Modal visible={Boolean(declineTarget)} transparent animationType="fade" onRequestClose={() => setDeclineTarget(null)}>
      <View style={styles.modalBackdrop}><View style={styles.modalCard}>
        <Text style={styles.modalTitle}>Request order cancellation</Text>
        <Text style={styles.subtitle}>Order {declineTarget?.orderNumber}. FitBazar will review this request before the customer is told the order is cancelled.</Text>
        <View style={styles.reasonList}>{declineReasons.map((item) => <Pressable key={item.value} accessibilityRole="radio" accessibilityState={{ selected: declineReasonCode === item.value }} onPress={() => setDeclineReasonCode(item.value)} style={[styles.reasonOption, declineReasonCode === item.value && styles.reasonOptionSelected]}><Ionicons name={declineReasonCode === item.value ? "radio-button-on" : "radio-button-off"} size={18} color={colors.goldDark}/><Text style={styles.reasonText}>{item.label}</Text></Pressable>)}</View>
        {declineReasonCode === "OTHER" ? <TextInput accessibilityLabel="Explain why you cannot fulfil the order" placeholder="Add a short explanation (required)" value={declineNote} onChangeText={setDeclineNote} maxLength={500} multiline style={styles.reasonInput}/> : null}
        <View style={styles.modalActions}><Pressable accessibilityRole="button" onPress={() => setDeclineTarget(null)} style={styles.cancelButton}><Text style={styles.cancelButtonText}>Keep order</Text></Pressable><Pressable accessibilityRole="button" disabled={update.isPending || (declineReasonCode === "OTHER" && declineNote.trim().length < 5)} onPress={() => declineTarget && update.mutate({ id: declineTarget.id, action: "DECLINE", reasonCode: declineReasonCode, reason: declineNote.trim() })} style={[styles.declineButton, (update.isPending || (declineReasonCode === "OTHER" && declineNote.trim().length < 5)) && styles.disabled]}><Text style={styles.declineButtonText}>{update.isPending ? "Sending..." : "Send for review"}</Text></Pressable></View>
      </View></View>
    </Modal>
  </Screen>;
}

function OrderCard({ order, updating, verifying, onUpdate, onDecline, onVerifyPayment }: { order: VendorOrder; updating: boolean; verifying: boolean; onUpdate: (status: Status) => void; onDecline: () => void; onVerifyPayment: () => void }) {
  const showFeedback = useFeedback();
  const invoice = order.invoice;
  const download = useMutation({
    mutationFn: (invoiceNumber: string) => shareOrderInvoice(order.id, invoiceNumber),
    onError: (error) => showFeedback(error.message, "error"),
  });
  const action = nextStatus[order.status];
  return <View style={styles.card}>
    <View style={styles.orderHeading}><View style={styles.orderTitle}><Text style={styles.orderNumber}>{order.orderNumber}</Text><Text style={styles.subtitle}>{shortDate(order.createdAt)} · {order.customer.name || "Customer"}</Text><Text style={styles.subtitle}>{order.customer.phone || order.customer.email || "No customer contact"}</Text></View><View style={styles.statusPill}><Text style={styles.statusText}>{order.status === "CANCELLATION_REVIEW" ? "ADMIN REVIEW" : order.status.replaceAll("_", " ")}</Text></View></View>
    {order.items.map((item) => {
      const image = item.product.images[0] ? optimizedImageUrl(item.product.images[0], 120) : null;
      return <View key={item.id} style={styles.itemRow}>{image ? <Image alt={item.product.name} source={{ uri: image }} style={styles.thumb}/> : <View style={styles.thumbPlaceholder}><Ionicons name="shirt-outline" size={18} color={colors.inkMuted}/></View>}<Text numberOfLines={2} style={styles.itemName}>{item.product.name}</Text><Text style={styles.quantity}>×{item.quantity}</Text></View>;
    })}
    <View style={styles.orderMeta}>
      <Text style={styles.subtitle}>{order.paymentMethod} · {order.paymentStatus}</Text>
      <Text style={styles.subtitle}>{[order.deliveryAddress?.line1, order.deliveryAddress?.additionalDetails, order.deliveryAddress?.district, order.deliveryAddress?.zone, order.deliveryAddress?.pincode].filter(Boolean).join(", ") || "Delivery address unavailable"}</Text>
      {order.deliveryAddress?.deliveryInstructions ? <Text style={styles.subtitle}>Delivery instructions: {order.deliveryAddress.deliveryInstructions}</Text> : null}
      {invoice && <Pressable accessibilityRole="button" disabled={download.isPending} onPress={() => download.mutate(invoice.invoiceNumber)} style={styles.verifyButton}>
        <Ionicons name="download-outline" size={17} color={colors.ink}/>
        <Text style={styles.actionText}>{download.isPending ? "Preparing PDF..." : "Save invoice PDF"}</Text>
      </Pressable>}
    </View>
    {order.paymentMethod === "SHOP_QR" ? <View style={styles.paymentBox}><Text style={styles.paymentTitle}>Shop QR transfer · {order.paymentStatus}</Text><Text style={styles.paymentReference}>Reference: {order.paymentReference || "Not provided"}</Text>{order.paymentStatus === "PENDING" && order.paymentReference ? <Pressable accessibilityRole="button" disabled={verifying} onPress={onVerifyPayment} style={[styles.verifyButton, verifying && styles.disabled]}><Ionicons name="checkmark-circle-outline" size={17} color={colors.ink}/><Text style={styles.actionText}>{verifying ? "Verifying..." : "Confirm payment received"}</Text></Pressable> : null}</View> : null}
    <View style={styles.cardFooter}><View><Text style={styles.subtitle}>Order total</Text><Text style={styles.total}>{money(order.totalAmount)}</Text></View>{action && action.status === "RECEIVED" ? <View style={styles.acceptActions}><SwipeAccept disabled={updating} onAccept={() => onUpdate(action.status)}/><Pressable accessibilityRole="button" disabled={updating} onPress={() => onUpdate(action.status)} style={[styles.actionButton, updating && styles.disabled]}><Text style={styles.actionText}>{updating ? "Updating..." : "Tap to accept"}</Text><Ionicons name="arrow-forward" size={16} color={colors.ink}/></Pressable><Pressable accessibilityRole="button" disabled={updating} onPress={onDecline} style={styles.declineSmall}><Text style={styles.declineSmallText}>Decline</Text></Pressable></View> : action ? <Pressable accessibilityRole="button" disabled={updating} onPress={() => onUpdate(action.status)} style={[styles.actionButton, updating && styles.disabled]}><Text style={styles.actionText}>{updating ? "Updating..." : action.label}</Text><Ionicons name="arrow-forward" size={16} color={colors.ink}/></Pressable> : <Text style={styles.subtitle}>{order.status === "CANCELLATION_REVIEW" ? "Waiting for FitBazar admin review" : "No action needed"}</Text>}</View>
    <OrderPaymentQr order={order}/>
  </View>;
}

function SwipeAccept({ disabled, onAccept }: { disabled: boolean; onAccept: () => void }) {
  const drag = useSharedValue(0);
  const maxDrag = 202;
  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: drag.value }] }));
  const gesture = Gesture.Pan().enabled(!disabled).activeOffsetX(6).failOffsetY([-12, 12])
    .onUpdate((event) => { drag.value = Math.min(maxDrag, Math.max(0, event.translationX)); })
    .onEnd(() => {
      if (drag.value > maxDrag * 0.76) {
        drag.value = withSpring(0);
        runOnJS(onAccept)();
      } else {
        drag.value = withSpring(0);
      }
    });

  return <View style={[styles.swipeTrack, disabled && styles.disabled]}>
    <Text pointerEvents="none" style={styles.swipeLabel}>{disabled ? "Accepting…" : "Swipe to accept"}</Text>
    <GestureDetector gesture={gesture}>
      <Animated.View style={[styles.swipeThumb, thumbStyle]}><Ionicons name="chevron-forward" size={20} color={colors.ink}/><Ionicons name="chevron-forward" size={20} color={colors.ink} style={styles.secondChevron}/></Animated.View>
    </GestureDetector>
  </View>;
}

function OrderPaymentQr({ order }: { order: VendorOrder }) {
  const client = useQueryClient();
  const showFeedback = useFeedback();
  const canLoad = order.paymentMethod === "COD" && order.paymentStatus === "PENDING" && ["RECEIVED", "PACKED", "HANDED_TO_DELIVERY"].includes(order.status);
  const qr = useQuery({
    queryKey: ["vendor-order-qr", order.id],
    queryFn: () => api.get<{ eligible: boolean; image: string | null; reference: string | null }>(`/api/orders/${encodeURIComponent(order.id)}/shop-qr?view=vendor`),
    enabled: canLoad,
  });

  async function attach() {
    try {
      const image = await pickShopQrImage();
      if (!image) return;
      const token = await readAccessToken();
      if (!token) throw new Error("Your session expired. Sign in again.");
      const file = await fetch(image.uri);
      if (!file.ok) throw new Error("Could not read the selected QR image.");
      const response = await fetch(`${API_BASE_URL}/api/orders/${encodeURIComponent(order.id)}/shop-qr?view=vendor`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": image.mime },
        body: await file.arrayBuffer(),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not attach the payment QR.");
      showFeedback("Payment QR attached to this order.", "success");
      await client.invalidateQueries({ queryKey: ["vendor-order-qr", order.id] });
    } catch (error) {
      showFeedback(error instanceof Error ? error.message : "Could not attach the payment QR.", "error");
    }
  }

  if (!canLoad || (qr.data && !qr.data.eligible && !qr.data.reference)) return null;
  return <View style={styles.qrBox}>
    <View style={styles.qrHeading}><Ionicons name="qr-code-outline" size={17} color={colors.goldDark}/><Text style={styles.qrTitle}>Shop payment QR</Text></View>
    {qr.isLoading ? <ActivityIndicator color={colors.goldDark}/> : null}
    {qr.data?.image ? <Image alt="Shop payment QR for this order" source={{ uri: qr.data.image }} style={styles.qrImage} resizeMode="contain"/> : null}
    {qr.data?.reference ? <Text style={styles.qrNote}>Customer reference: {qr.data.reference}. Verify it in your bank app before confirming payment.</Text> : qr.data?.eligible && !qr.data.image ? <><Text style={styles.qrNote}>Attach your PNG or JPEG QR for this customer. Payment stays pending until the bank reference is checked.</Text><Pressable accessibilityRole="button" onPress={() => void attach()} style={styles.qrButton}><Ionicons name="cloud-upload-outline" size={16} color={colors.ink}/><Text style={styles.actionText}>Attach payment QR</Text></Pressable></> : null}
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
  acceptActions: { alignItems: "flex-end", gap: 7 },
  swipeTrack: { width: 250, height: 46, justifyContent: "center", borderRadius: 23, backgroundColor: "#f5e6c8", paddingHorizontal: 4 },
  swipeLabel: { color: colors.goldDark, fontSize: 12, fontWeight: "900", textAlign: "center" },
  swipeThumb: { position: "absolute", left: 4, width: 42, height: 38, flexDirection: "row", alignItems: "center", justifyContent: "center", borderRadius: 20, backgroundColor: colors.gold },
  secondChevron: { marginLeft: -11 },
  qrBox: { gap: 8, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: spacing.md },
  qrHeading: { flexDirection: "row", alignItems: "center", gap: 6 },
  qrTitle: { color: colors.ink, fontSize: 13, fontWeight: "900" },
  qrImage: { width: 150, height: 150, alignSelf: "flex-start", backgroundColor: colors.surface },
  qrNote: { color: colors.inkMuted, fontSize: 11, lineHeight: 17 },
  qrButton: { minHeight: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, alignSelf: "flex-start", borderRadius: radius.sm, backgroundColor: colors.gold, paddingHorizontal: 12 },
  paymentBox: { gap: 6, borderRadius: radius.sm, backgroundColor: colors.mist, padding: spacing.sm },
  paymentTitle: { color: colors.ink, fontSize: 12, fontWeight: "900" },
  paymentReference: { color: colors.inkMuted, fontSize: 12 },
  verifyButton: { minHeight: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: radius.sm, backgroundColor: colors.gold, paddingHorizontal: 12 },
  disabled: { opacity: 0.6 },
  orderMeta: { gap: 3, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: spacing.sm },
  declineSmall: { minHeight: 38, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.danger, borderRadius: radius.sm, paddingHorizontal: 12 },
  declineSmallText: { color: colors.danger, fontSize: 12, fontWeight: "900" },
  modalBackdrop: { flex: 1, justifyContent: "center", padding: spacing.lg, backgroundColor: "rgba(10, 17, 31, 0.58)" },
  modalCard: { gap: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface, padding: spacing.lg },
  modalTitle: { color: colors.ink, fontSize: 18, fontWeight: "900" },
  reasonList: { gap: 7 },
  reasonOption: { minHeight: 42, flexDirection: "row", alignItems: "center", gap: 9, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, paddingHorizontal: 10 },
  reasonOptionSelected: { borderColor: colors.goldDark, backgroundColor: colors.mist },
  reasonText: { color: colors.ink, fontSize: 12, fontWeight: "700" },
  reasonInput: { minHeight: 82, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, padding: spacing.sm, color: colors.ink, textAlignVertical: "top" },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", gap: spacing.sm },
  cancelButton: { minHeight: 42, justifyContent: "center", paddingHorizontal: 12 },
  cancelButtonText: { color: colors.inkMuted, fontSize: 12, fontWeight: "800" },
  declineButton: { minHeight: 42, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, backgroundColor: colors.ink, paddingHorizontal: 14 },
  declineButtonText: { color: colors.surface, fontSize: 12, fontWeight: "900" },
  empty: { alignItems: "center", gap: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surface, padding: spacing.xl },
  emptyTitle: { color: colors.ink, fontSize: 16, fontWeight: "900" },
  link: { color: colors.goldDark, fontWeight: "900" },
});
