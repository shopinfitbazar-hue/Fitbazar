import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CheckoutPayloadDto, OrderDto, SupportedPaymentMethod } from "@fitbazar/shared-types";
import { api } from "@/api/client";
import { CartSavingsNudge } from "@/components/CartSavingsNudge";
import { EmptyState } from "@/components/EmptyState";
import { useFeedback } from "@/components/FeedbackToast";
import { PrimaryButton } from "@/components/PrimaryButton";
import { Screen } from "@/components/Screen";
import { useAuthStore } from "@/state/auth";
import { colors, radius, spacing } from "@/styles/theme";
import { money } from "@/utils/format";
import type { MobileCartData } from "@/utils/cart";

const initialAddress = { name: "", phone: "", line1: "", zone: "Kathmandu", district: "Kathmandu", pincode: "44600", email: "" };
const paymentOptions: Array<{ value: SupportedPaymentMethod; label: string; icon: keyof typeof Ionicons.glyphMap }> = [
  { value: "COD", label: "Cash on Delivery", icon: "cash-outline" },
  { value: "ESEWA", label: "eSewa", icon: "wallet-outline" },
  { value: "KHALTI", label: "Khalti", icon: "phone-portrait-outline" },
  { value: "CONNECTIPS", label: "connectIPS", icon: "business-outline" },
  { value: "FONEPAY", label: "Fonepay", icon: "qr-code-outline" },
  { value: "LOCAL_CARD", label: "Credit / Debit Card", icon: "card-outline" },
];

export default function CheckoutScreen() {
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const showFeedback = useFeedback();
  const [address, setAddress] = useState(initialAddress);
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountAmount: number } | null>(null);
  const [selectedPayment, setSelectedPayment] = useState<SupportedPaymentMethod>("COD");
  const cart = useQuery({
    queryKey: ["mobile-cart"],
    queryFn: () => api.mobileCart(),
    enabled: Boolean(user),
    staleTime: 0,
    refetchOnMount: "always",
  });
  const addresses = useQuery({ queryKey: ["mobile-addresses"], queryFn: () => api.mobileAddresses(), enabled: Boolean(user) });
  const paymentMethods = useQuery({ queryKey: ["payment-methods"], queryFn: () => api.paymentMethods(), staleTime: 5 * 60_000 });
  const items = useMemo(() => cart.data?.items ?? [], [cart.data?.items]);
  const subtotal = useMemo(() => items.reduce((sum, item) => sum + item.price * item.quantity, 0), [items]);
  const savings = useQuery({
    queryKey: ["mobile-savings-nudge", "checkout", subtotal],
    queryFn: () => api.mobileSavingsNudge(),
    enabled: Boolean(user),
    staleTime: 30_000,
  });
  const shipping = subtotal > 0 && !savings.data?.nudge?.unlocked ? 100 : 0;
  const total = Math.max(0, subtotal - (appliedCoupon?.discountAmount || 0) + shipping);

  useEffect(() => {
    if (!user) return;
    setAddress((current) => ({ ...current, name: user.name || "", phone: user.phone || "", email: user.email || "" }));
  }, [user]);
  useEffect(() => {
    const saved = addresses.data?.addresses.find((item) => item.isDefault) || addresses.data?.addresses[0];
    if (saved) setAddress((current) => ({ ...current, name: saved.name, phone: saved.phone, line1: saved.line1, zone: saved.zone, district: saved.district }));
  }, [addresses.data]);

  const applyCoupon = useMutation({
    mutationFn: () => api.validateCoupon(couponCode.trim().toUpperCase(), subtotal),
    onSuccess: ({ coupon }) => setAppliedCoupon({ code: coupon.code, discountAmount: coupon.discountAmount }),
    onError: (error) => showFeedback(error instanceof Error ? error.message : "Try another coupon code.", "error"),
  });

  async function applySuggestedCoupon(code: string) {
    const normalized = code.trim().toUpperCase();
    setCouponCode(normalized);
    try {
      const { coupon } = await api.validateCoupon(normalized, subtotal);
      setAppliedCoupon({ code: coupon.code, discountAmount: coupon.discountAmount });
      showFeedback(`${coupon.code} applied.`, "success");
    } catch (error) {
      showFeedback(error instanceof Error ? error.message : "Try another coupon code.", "error");
    }
  }

  const checkout = useMutation({
    mutationFn: async () => {
      if (!items.length) throw new Error("Your cart is empty.");
      if (!address.name || !address.phone || !address.line1 || !address.zone || !address.district || !address.pincode) throw new Error("Please complete your shipping address.");
      const payload: CheckoutPayloadDto = {
        items: items.map((item) => ({ productId: item.productId, quantity: item.quantity, size: item.size, color: item.color })),
        address,
        paymentMethod: selectedPayment,
        deliveryMethod: "standard",
        couponCode: appliedCoupon?.code,
        idempotencyKey: `customer-app-${Date.now()}`,
      };
      const startedAt = Date.now();
      const response = selectedPayment === "COD" ? await api.mobileCheckout(payload) : await api.initiatePayment(payload);
      return { response, startedAt };
    },
    onSuccess: async ({ response, startedAt }) => {
      if ("mode" in response && response.mode !== "completed") {
        const paymentUrl = response.launchUrl || response.redirectUrl;
        if (!paymentUrl) {
          showFeedback("The payment provider did not return a secure payment link.", "error");
          return;
        }

        await WebBrowser.openBrowserAsync(paymentUrl, { showTitle: true });
        const latest = await api.mobileOrders({ pageSize: 10 });
        const completedOrder = latest.orders.find((order) => new Date(order.createdAt).getTime() >= startedAt - 5_000 && order.paymentMethod === selectedPayment);
        await queryClient.invalidateQueries({ queryKey: ["mobile-orders"] });

        if (!completedOrder) {
          showFeedback("Payment was not completed. Your cart is still safe.", "info");
          return;
        }

        await finishOrder([completedOrder]);
        return;
      }

      await finishOrder(response.orders || []);
    },
    onError: (error) => showFeedback(error instanceof Error ? error.message : "Checkout failed. Please try again.", "error"),
  });

  async function finishOrder(orders: OrderDto[]) {
    queryClient.setQueryData<MobileCartData>(["mobile-cart"], { items: [] });
    await api.clearMobileCart().catch(() => undefined);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["mobile-cart"] }),
      queryClient.invalidateQueries({ queryKey: ["mobile-orders"] }),
      queryClient.invalidateQueries({ queryKey: ["mobile-savings-nudge"] }),
    ]);
    router.replace({ pathname: "/order-success", params: { order: orders[0]?.orderNumber || "FITBAZAR" } });
  }

  if (!user) {
    return (
      <Screen>
        <EmptyState title="Login to checkout" message="Your secure checkout is connected to your FitBazar customer account." />
        <PrimaryButton onPress={() => router.replace("/login")}>Login</PrimaryButton>
      </Screen>
    );
  }

  return (
    <Screen contentStyle={styles.screen}>
      <Text style={styles.title}>Checkout</Text>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Shipping Address</Text>
        {(["name", "phone", "line1", "district", "zone", "pincode"] as const).map((field) => <TextInput key={field} onChangeText={(value) => setAddress((current) => ({ ...current, [field]: value }))} placeholder={field === "line1" ? "Street address" : field[0].toUpperCase() + field.slice(1)} placeholderTextColor={colors.inkMuted} style={styles.input} value={address[field]} />)}
      </View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Shipping Method</Text>
        <View style={styles.optionRow}><Ionicons name="radio-button-on" size={20} color={colors.ink} /><View style={styles.optionCopy}><Text style={styles.optionTitle}>Standard Shipping</Text><Text style={styles.optionMeta}>3-5 business days</Text></View><Text style={styles.free}>Free</Text></View>
      </View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Payment Method</Text>
        {paymentOptions.map((option) => {
          const available = paymentMethods.data?.methods[option.value] ?? option.value === "COD";
          const selected = selectedPayment === option.value;
          return (
            <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected, disabled: !available }} disabled={!available} key={option.value} onPress={() => setSelectedPayment(option.value)} style={[styles.paymentRow, !available && styles.paymentDisabled]}>
              <Ionicons name={selected ? "radio-button-on" : "radio-button-off"} size={20} color={selected ? colors.ink : colors.inkMuted} />
              <Ionicons name={option.icon} size={19} color={available ? colors.goldDark : colors.inkMuted} />
              <Text style={[styles.optionTitle, !available && styles.disabledText]}>{option.label}</Text>
              {!available ? <Text style={styles.soon}>Not configured</Text> : null}
            </Pressable>
          );
        })}
      </View>
      {items.length ? (
        <CartSavingsNudge
          loading={savings.isLoading && Boolean(user)}
          nudge={savings.data?.nudge}
          onApplyCoupon={(code) => void applySuggestedCoupon(code)}
        />
      ) : null}
      <View style={styles.couponRow}><TextInput autoCapitalize="characters" onChangeText={setCouponCode} placeholder="Coupon code" placeholderTextColor={colors.inkMuted} style={[styles.input, styles.couponInput]} value={couponCode} /><Pressable accessibilityRole="button" disabled={!couponCode.trim() || applyCoupon.isPending} onPress={() => applyCoupon.mutate()} style={styles.applyButton}><Text style={styles.applyText}>Apply</Text></Pressable></View>
      <View style={styles.summary}>
        <View style={styles.summaryRow}><Text style={styles.summaryLabel}>Subtotal</Text><Text style={styles.summaryValue}>{money(subtotal)}</Text></View>
        <View style={styles.summaryRow}><Text style={styles.summaryLabel}>Shipping</Text><Text style={shipping ? styles.summaryValue : styles.free}>{shipping ? money(shipping) : "Free"}</Text></View>
        {appliedCoupon ? <View style={styles.summaryRow}><Text style={styles.summaryLabel}>Coupon {appliedCoupon.code}</Text><Text style={styles.discount}>-{money(appliedCoupon.discountAmount)}</Text></View> : null}
        <View style={styles.totalRow}><Text style={styles.totalLabel}>Total</Text><Text style={styles.totalValue}>{money(total)}</Text></View>
      </View>
      <PrimaryButton disabled={!items.length || cart.isLoading} loading={checkout.isPending} onPress={() => checkout.mutate()}>Place Order</PrimaryButton>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { paddingTop: spacing.sm },
  title: { color: colors.ink, fontSize: 23, fontWeight: "900" },
  section: { gap: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.line, paddingBottom: spacing.lg },
  sectionTitle: { color: colors.ink, fontSize: 16, fontWeight: "900" },
  input: { minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface, color: colors.ink, paddingHorizontal: spacing.md },
  optionRow: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  paymentRow: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.line },
  paymentDisabled: { opacity: 0.5 },
  optionCopy: { flex: 1 },
  optionTitle: { flex: 1, color: colors.ink, fontWeight: "800" },
  optionMeta: { color: colors.inkMuted, fontSize: 11 },
  disabledText: { color: colors.inkMuted },
  soon: { color: colors.inkMuted, fontSize: 10, fontWeight: "800" },
  free: { color: colors.success, fontSize: 12, fontWeight: "900" },
  couponRow: { flexDirection: "row", gap: spacing.sm },
  couponInput: { flex: 1 },
  applyButton: { width: 84, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, backgroundColor: colors.ink },
  applyText: { color: colors.surface, fontWeight: "900" },
  summary: { gap: spacing.sm },
  summaryRow: { flexDirection: "row", justifyContent: "space-between" },
  summaryLabel: { color: colors.inkMuted },
  summaryValue: { color: colors.ink, fontWeight: "800" },
  discount: { color: colors.success, fontWeight: "900" },
  totalRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: colors.line, paddingTop: spacing.md },
  totalLabel: { color: colors.ink, fontSize: 16, fontWeight: "900" },
  totalValue: { color: colors.ink, fontSize: 21, fontWeight: "900" },
});
