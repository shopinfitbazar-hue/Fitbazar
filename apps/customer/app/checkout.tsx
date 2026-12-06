import { useEffect, useMemo, useState } from "react";
import { Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import * as Location from "expo-location";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CheckoutPayloadDto, OrderDto, SupportedPaymentMethod } from "@fitbazar/shared-types";
import { api } from "@/api/client";
import { CartSavingsNudge } from "@/components/CartSavingsNudge";
import { AddressPlaceSearch } from "@/components/AddressPlaceSearch";
import { DeliveryPinPicker } from "@/components/DeliveryPinPicker";
import { EmptyState } from "@/components/EmptyState";
import { useFeedback } from "@/components/FeedbackToast";
import { PrimaryButton } from "@/components/PrimaryButton";
import { Screen } from "@/components/Screen";
import { PhoneNumberInput } from "@/components/PhoneNumberInput";
import { useAuthStore } from "@/state/auth";
import { colors, radius, spacing } from "@/styles/theme";
import { money } from "@/utils/format";
import type { MobileCartData } from "@/utils/cart";

const initialAddress = { label: "HOME", name: "", phone: "", line1: "", additionalDetails: "", deliveryInstructions: "", latitude: null as number | null, longitude: null as number | null, zone: "Kathmandu", district: "Kathmandu", pincode: "", email: "" };
const paymentOptions: Array<{ value: SupportedPaymentMethod; label: string; icon: keyof typeof Ionicons.glyphMap }> = [
  { value: "COD", label: "Cash on Delivery", icon: "cash-outline" },
  { value: "SHOP_QR", label: "Pay shop by QR", icon: "qr-code-outline" },
  { value: "ESEWA", label: "eSewa", icon: "wallet-outline" },
  { value: "KHALTI", label: "Khalti", icon: "phone-portrait-outline" },
  { value: "CONNECTIPS", label: "connectIPS", icon: "business-outline" },
  { value: "FONEPAY", label: "Fonepay", icon: "qr-code-outline" },
  { value: "LOCAL_CARD", label: "Credit / Debit Card", icon: "card-outline" },
];

type ShopQrPreview = { grandTotal: number; vendors: Array<{ vendorId: string; vendorName: string; paymentQr: string; itemSubtotal: number; couponDiscount: number; shippingAmount: number; totalAmount: number }> };

export default function CheckoutScreen() {
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const showFeedback = useFeedback();
  const [address, setAddress] = useState(initialAddress);
  const [addressSelection, setAddressSelection] = useState<string | null>(null);
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountAmount: number } | null>(null);
  const [paymentReferences, setPaymentReferences] = useState<Record<string, string>>({});
  const [selectedPayment, setSelectedPayment] = useState<SupportedPaymentMethod>("COD");
  const [locating, setLocating] = useState(false);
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
  const qrCheckoutInput = useMemo(() => ({
    items: items.map((item) => ({ productId: item.productId, quantity: item.quantity, size: item.size, color: item.color })),
    address,
    paymentMethod: "SHOP_QR" as const,
    deliveryMethod: "standard" as const,
    couponCode: appliedCoupon?.code,
  }), [address, appliedCoupon?.code, items]);
  const addressReady = Boolean(address.name.trim() && address.phone.trim() && address.line1.trim() && address.zone.trim() && address.district.trim() && address.pincode.trim());
  const qrPreview = useQuery({
    queryKey: ["mobile-shop-qr-preview", qrCheckoutInput],
    queryFn: () => api.post<ShopQrPreview>("/api/mobile/v1/customer/checkout-preview", qrCheckoutInput),
    enabled: selectedPayment === "SHOP_QR" && items.length > 0 && addressReady,
    staleTime: 10_000,
  });
  const savings = useQuery({
    queryKey: ["mobile-savings-nudge", "checkout", subtotal],
    queryFn: () => api.mobileSavingsNudge(),
    enabled: Boolean(user),
    staleTime: 30_000,
  });
  const shipping = subtotal > 0 && !savings.data?.nudge?.unlocked ? 100 : 0;
  const total = Math.max(0, subtotal - (appliedCoupon?.discountAmount || 0) + shipping);
  const displayTotal = selectedPayment === "SHOP_QR" && qrPreview.data ? qrPreview.data.grandTotal : total;
  const displayShipping = selectedPayment === "SHOP_QR" && qrPreview.data
    ? qrPreview.data.vendors.reduce((sum, vendor) => sum + vendor.shippingAmount, 0)
    : shipping;
  const displayCouponDiscount = selectedPayment === "SHOP_QR" && qrPreview.data
    ? qrPreview.data.vendors.reduce((sum, vendor) => sum + vendor.couponDiscount, 0)
    : appliedCoupon?.discountAmount || 0;
  const canPayShopsByQr = items.length > 0 && items.every((item) => Boolean(item.paymentQr));

  useEffect(() => setPaymentReferences({}), [qrCheckoutInput]);
  useEffect(() => {
    if (selectedPayment === "SHOP_QR" && !canPayShopsByQr) setSelectedPayment("COD");
  }, [canPayShopsByQr, selectedPayment]);

  useEffect(() => {
    if (!user) return;
    setAddress((current) => ({ ...current, name: user.name || "", phone: user.phone || "", email: user.email || "" }));
  }, [user]);
  useEffect(() => {
    const saved = addresses.data?.addresses.find((item) => item.isDefault) || addresses.data?.addresses[0];
    if (!saved || addressSelection !== null) return;
    setAddressSelection(saved.id || "");
    setAddress((current) => ({
      ...current,
      label: saved.label || "HOME",
      name: saved.name,
      phone: saved.phone,
      line1: saved.line1,
      additionalDetails: saved.additionalDetails || "",
      deliveryInstructions: saved.deliveryInstructions || "",
      latitude: saved.latitude ?? null,
      longitude: saved.longitude ?? null,
      zone: saved.zone,
      district: saved.district,
      pincode: saved.pincode || "",
    }));
  }, [addresses.data, addressSelection]);

  async function useCurrentLocation() {
    setAddressSelection("");
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") throw new Error("Location permission was not granted. You can search or enter the address manually.");
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;
      setAddress((current) => ({ ...current, latitude, longitude }));
      const result = await api.reverseGeocodeAddress(latitude, longitude);
      setAddress((current) => ({ ...current, line1: result.formattedAddress || current.line1, district: result.district || current.district, zone: result.zone || current.zone, pincode: result.pincode || current.pincode, latitude, longitude }));
    } catch (error) {
      showFeedback(error instanceof Error ? error.message : "Could not read your location. Enter the address manually.", "info");
    } finally { setLocating(false); }
  }

  function selectAddress(saved: NonNullable<typeof addresses.data>["addresses"][number]) {
    setAddressSelection(saved.id || "");
    setAddress((current) => ({
      ...current,
      label: saved.label || "HOME",
      name: saved.name,
      phone: saved.phone,
      line1: saved.line1,
      additionalDetails: saved.additionalDetails || "",
      deliveryInstructions: saved.deliveryInstructions || "",
      latitude: saved.latitude ?? null,
      longitude: saved.longitude ?? null,
      zone: saved.zone,
      district: saved.district,
      pincode: saved.pincode || "",
      email: current.email,
    }));
  }

  function editAddress(fields: Partial<typeof initialAddress>) {
    setAddressSelection("");
    setAddress((current) => ({ ...current, ...fields }));
  }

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
      if (selectedPayment === "SHOP_QR") {
        if (!canPayShopsByQr || !qrPreview.data?.vendors.length) throw new Error("Prepare the shop QR amounts before placing this order.");
        if (qrPreview.data.vendors.some((vendor) => (paymentReferences[vendor.vendorId] || "").trim().length < 4)) throw new Error("Enter each shop’s bank or wallet reference after paying.");
      }
      const payload: CheckoutPayloadDto = {
        items: items.map((item) => ({ productId: item.productId, quantity: item.quantity, size: item.size, color: item.color })),
        address,
        paymentMethod: selectedPayment,
        deliveryMethod: "standard",
        couponCode: appliedCoupon?.code,
        ...(selectedPayment === "SHOP_QR" ? { paymentReferences } : {}),
        idempotencyKey: `customer-app-${Date.now()}`,
      };
      const startedAt = Date.now();
      const response = selectedPayment === "COD" || selectedPayment === "SHOP_QR" ? await api.mobileCheckout(payload) : await api.initiatePayment(payload);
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

        await finishOrder([completedOrder], selectedPayment);
        return;
      }

      await finishOrder(response.orders || [], selectedPayment);
    },
    onError: (error) => showFeedback(error instanceof Error ? error.message : "Checkout failed. Please try again.", "error"),
  });

  async function finishOrder(orders: OrderDto[], paymentMethod: SupportedPaymentMethod) {
    queryClient.setQueryData<MobileCartData>(["mobile-cart"], { items: [] });
    await api.clearMobileCart().catch(() => undefined);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["mobile-cart"] }),
      queryClient.invalidateQueries({ queryKey: ["mobile-orders"] }),
      queryClient.invalidateQueries({ queryKey: ["mobile-savings-nudge"] }),
    ]);
    router.replace({ pathname: "/order-success", params: { order: orders[0]?.orderNumber || "FITBAZAR", payment: paymentMethod } });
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
        {addresses.data?.addresses.length ? <View style={styles.savedAddressList}><Text style={styles.savedAddressLabel}>Choose saved</Text><View style={styles.savedAddressRow}>{addresses.data.addresses.map((saved) => <Pressable accessibilityRole="radio" accessibilityState={{ checked: addressSelection === saved.id }} key={saved.id} disabled={locating} onPress={() => selectAddress(saved)} style={[styles.savedAddressOption, addressSelection === saved.id && styles.savedAddressSelected]}><Text style={styles.savedAddressTitle}>{saved.label === "WORK" ? "Work" : saved.label === "OTHER" ? "Other" : "Home"}</Text><Text numberOfLines={1} style={styles.savedAddressMeta}>{saved.line1}</Text></Pressable>)}</View></View> : null}
        <Pressable accessibilityRole="button" disabled={locating} onPress={() => editAddress({ ...initialAddress, name: user.name || "", phone: user.phone || "", email: user.email })} style={styles.locationAction}><Text style={styles.link}>Add new address</Text></Pressable>
        <AddressPlaceSearch value={address.line1} onSelect={(place) => editAddress({ line1: place.line1, district: place.district || address.district, zone: place.zone || address.zone, pincode: place.pincode || address.pincode, latitude: place.latitude, longitude: place.longitude })}/>
        <Pressable accessibilityRole="button" disabled={locating} onPress={() => void useCurrentLocation()} style={styles.locationAction}><Text style={styles.link}>{locating ? "Locating…" : "Use current location"}</Text></Pressable>
        <DeliveryPinPicker latitude={address.latitude} longitude={address.longitude} disabled={locating} onConfirm={editAddress} />
        {(["name", "phone", "line1", "additionalDetails", "district", "zone", "pincode", "deliveryInstructions"] as const).map((field) => field === "phone" ? <PhoneNumberInput key={field} value={address.phone} onChange={(phone) => editAddress({ phone })} /> : <TextInput key={field} maxLength={field === "deliveryInstructions" ? 500 : undefined} multiline={field === "deliveryInstructions"} onChangeText={(value) => editAddress({ [field]: value })} placeholder={field === "line1" ? "Street address" : field === "additionalDetails" ? "Building, floor or landmark" : field === "deliveryInstructions" ? "Delivery instructions (optional)" : field[0].toUpperCase() + field.slice(1)} placeholderTextColor={colors.inkMuted} style={[styles.input, field === "deliveryInstructions" && styles.multiline]} value={address[field]} />)}
      </View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Shipping Method</Text>
        <View style={styles.optionRow}><Ionicons name="radio-button-on" size={20} color={colors.ink} /><View style={styles.optionCopy}><Text style={styles.optionTitle}>Standard Shipping</Text><Text style={styles.optionMeta}>3-5 business days</Text></View><Text style={displayShipping ? styles.summaryValue : styles.free}>{displayShipping ? money(displayShipping) : "Free"}</Text></View>
      </View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Payment Method</Text>
        {paymentOptions.map((option) => {
          const available = option.value === "SHOP_QR" ? canPayShopsByQr : paymentMethods.data?.methods[option.value] ?? option.value === "COD";
          const selected = selectedPayment === option.value;
          return (
            <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected, disabled: !available }} disabled={!available} key={option.value} onPress={() => setSelectedPayment(option.value)} style={[styles.paymentRow, !available && styles.paymentDisabled]}>
              <Ionicons name={selected ? "radio-button-on" : "radio-button-off"} size={20} color={selected ? colors.ink : colors.inkMuted} />
              <Ionicons name={option.icon} size={19} color={available ? colors.goldDark : colors.inkMuted} />
              <Text style={[styles.optionTitle, !available && styles.disabledText]}>{option.label}</Text>
              {!available ? <Text style={styles.soon}>{option.value === "SHOP_QR" ? "Not offered by every shop" : "Not configured"}</Text> : null}
            </Pressable>
          );
        })}
      </View>
      {selectedPayment === "SHOP_QR" ? <View style={styles.qrPaymentPanel}>
        <View style={styles.qrHeading}><Ionicons name="shield-checkmark-outline" size={18} color={colors.goldDark}/><Text style={styles.sectionTitle}>Pay each shop directly</Text></View>
        <Text style={styles.qrInstructions}>Scan each shop’s QR in your bank or wallet app, pay the exact amount shown, then enter its transfer reference. Shops verify transfers manually before dispatch.</Text>
        {!addressReady ? <Text style={styles.qrHint}>Complete your delivery address to calculate exact shop totals.</Text> : null}
        {qrPreview.isFetching ? <Text style={styles.qrHint}>Calculating each shop’s order total…</Text> : null}
        {qrPreview.isError ? <Text accessibilityRole="alert" style={styles.qrError}>{qrPreview.error instanceof Error ? qrPreview.error.message : "Could not prepare QR payment."}</Text> : null}
        {qrPreview.data?.vendors.map((vendor) => <View key={vendor.vendorId} style={styles.qrVendor}>
          <View style={styles.qrVendorHeading}><Text style={styles.qrVendorName}>{vendor.vendorName}</Text><Text style={styles.qrAmount}>{money(vendor.totalAmount)}</Text></View>
          <Image alt={`${vendor.vendorName} payment QR`} accessibilityLabel={`${vendor.vendorName} payment QR`} source={{ uri: vendor.paymentQr }} resizeMode="contain" style={styles.qrImage}/>
          <TextInput accessibilityLabel={`Transfer reference for ${vendor.vendorName}`} autoCapitalize="characters" onChangeText={(value) => setPaymentReferences((current) => ({ ...current, [vendor.vendorId]: value }))} placeholder="Bank / wallet transaction reference" placeholderTextColor={colors.inkMuted} style={styles.input} value={paymentReferences[vendor.vendorId] || ""}/>
        </View>)}
      </View> : null}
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
        <View style={styles.summaryRow}><Text style={styles.summaryLabel}>Shipping</Text><Text style={displayShipping ? styles.summaryValue : styles.free}>{displayShipping ? money(displayShipping) : "Free"}</Text></View>
        {appliedCoupon ? <View style={styles.summaryRow}><Text style={styles.summaryLabel}>Coupon {appliedCoupon.code}</Text><Text style={styles.discount}>-{money(displayCouponDiscount)}</Text></View> : null}
        <View style={styles.totalRow}><Text style={styles.totalLabel}>Total</Text><Text style={styles.totalValue}>{money(displayTotal)}</Text></View>
      </View>
      <PrimaryButton disabled={!items.length || cart.isLoading || (selectedPayment === "SHOP_QR" && (qrPreview.isFetching || !qrPreview.data?.vendors.length))} loading={checkout.isPending} onPress={() => checkout.mutate()}>{selectedPayment === "SHOP_QR" ? "Submit payment references" : "Place Order"}</PrimaryButton>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { paddingTop: spacing.sm },
  title: { color: colors.ink, fontSize: 23, fontWeight: "900" },
  section: { gap: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.line, paddingBottom: spacing.lg },
  sectionTitle: { color: colors.ink, fontSize: 16, fontWeight: "900" },
  savedAddressList: { gap: spacing.xs }, savedAddressLabel: { color: colors.inkMuted, fontSize: 11, fontWeight: "800" }, savedAddressRow: { gap: spacing.xs }, savedAddressOption: { gap: 3, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, padding: spacing.sm }, savedAddressSelected: { borderColor: colors.goldDark, backgroundColor: colors.mist }, savedAddressTitle: { color: colors.ink, fontSize: 12, fontWeight: "900" }, savedAddressMeta: { color: colors.inkMuted, fontSize: 11 },
  input: { minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface, color: colors.ink, paddingHorizontal: spacing.md }, multiline: { minHeight: 62, paddingTop: 10, textAlignVertical: "top" }, locationAction: { minHeight: 36, justifyContent: "center" }, link: { color: colors.goldDark, fontSize: 12, fontWeight: "900" },
  optionRow: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  paymentRow: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.line },
  paymentDisabled: { opacity: 0.5 },
  optionCopy: { flex: 1 },
  optionTitle: { flex: 1, color: colors.ink, fontWeight: "800" },
  optionMeta: { color: colors.inkMuted, fontSize: 11 },
  disabledText: { color: colors.inkMuted },
  soon: { color: colors.inkMuted, fontSize: 10, fontWeight: "800" },
  qrPaymentPanel: { gap: spacing.sm, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, padding: spacing.md },
  qrHeading: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  qrInstructions: { color: colors.inkMuted, fontSize: 12, lineHeight: 18 },
  qrHint: { color: colors.goldDark, fontSize: 12, fontWeight: "800" },
  qrError: { color: colors.danger, fontSize: 12, fontWeight: "700" },
  qrVendor: { alignItems: "center", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: spacing.md },
  qrVendorHeading: { width: "100%", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
  qrVendorName: { flex: 1, color: colors.ink, fontSize: 13, fontWeight: "900" },
  qrAmount: { color: colors.ink, fontSize: 16, fontWeight: "900" },
  qrImage: { width: 190, height: 190, backgroundColor: colors.surface },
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
