import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import { PhoneNumberInput } from "@/components/PhoneNumberInput";
import { PrimaryButton } from "@/components/PrimaryButton";
import { Screen } from "@/components/Screen";
import { useAuthStore } from "@/state/auth";
import { colors, radius, spacing } from "@/styles/theme";

const endpoint = "/api/mobile/v1/account/vendor-access";
const labels = {
  NOT_REQUESTED: "Not Requested",
  PENDING: "Pending Admin Approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};
type Access = {
  status: keyof typeof labels;
  canRequest: boolean;
  hasVendorAccess: boolean;
  existingShop: { shopName: string } | null;
  request: { rejectionReason?: string | null } | null;
};
const fields = [
  { key: "shopName", label: "Shop name", limit: 120 },
  { key: "category", label: "Category (optional)", limit: 80 },
  { key: "description", label: "About your business (optional)", limit: 1200 },
  { key: "address", label: "Business address (optional)", limit: 300 },
  { key: "district", label: "District (optional)", limit: 100 },
] as const;

export default function VendorAccessScreen() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const [form, setForm] = useState({ shopName: "", category: "", description: "", address: "", district: "", phone: "" });
  const access = useQuery({ queryKey: ["vendor-access", user?.id], queryFn: () => api.get<Access>(endpoint), enabled: Boolean(user), retry: false });
  const { refetch } = access;
  useFocusEffect(useCallback(() => { if (user?.id) void refetch(); }, [refetch, user?.id]));
  const submit = useMutation({
    mutationFn: () => api.post(endpoint, { ...form, shopName: access.data?.existingShop?.shopName ?? form.shopName }),
    onSuccess: () => void refetch(),
  });
  const info = access.data;

  if (!user) return <Screen><PrimaryButton onPress={() => router.push("/login")}>Sign in</PrimaryButton></Screen>;
  return <Screen>
    <Text accessibilityRole="header" style={styles.title}>Become a Vendor</Text>
    {access.isPending && <ActivityIndicator color={colors.goldDark} />}
    {access.isError && <View style={styles.panel}>
      <Text style={styles.text}>{access.error.message}</Text>
      <PrimaryButton onPress={() => void refetch()}>Try again</PrimaryButton>
      <PrimaryButton tone="light" onPress={() => void logout().then(() => router.replace("/login"))}>Sign in again</PrimaryButton>
    </View>}
    {info && <View style={styles.panel}>
      <Text style={styles.status}>{labels[info.status]}</Text>
      {info.status === "PENDING" && <Text style={styles.text}>Your vendor access request is awaiting admin approval.</Text>}
      {info.status === "REJECTED" && !!info.request?.rejectionReason && <Text style={styles.text}>{info.request.rejectionReason}</Text>}
      {info.hasVendorAccess && <PrimaryButton onPress={() => router.replace("/(tabs)/vendor")}>Open shop dashboard</PrimaryButton>}
      {info.canRequest && <>
        {info.existingShop ? <Text style={styles.text}>Request access to {info.existingShop.shopName}.</Text> : <>
          {fields.map(({ key, label, limit }) => <View key={key} style={styles.field}>
            <Text style={styles.text}>{label}</Text>
            <TextInput accessibilityLabel={label} maxLength={limit} multiline={key === "description"} value={form[key]} onChangeText={(value) => setForm((previous) => ({ ...previous, [key]: value }))} style={styles.input} />
          </View>)}
          <Text style={styles.text}>Business phone (optional)</Text>
          <PhoneNumberInput value={form.phone} onChange={(phone) => setForm((previous) => ({ ...previous, phone }))} />
        </>}
        {submit.error && <Text accessibilityLiveRegion="polite" style={styles.error}>{submit.error.message}</Text>}
        <PrimaryButton loading={submit.isPending || (submit.isSuccess && access.isFetching)} disabled={!info.existingShop && !form.shopName.trim()} onPress={() => submit.mutate()}>Request Vendor Access</PrimaryButton>
      </>}
    </View>}
  </Screen>;
}

const styles = StyleSheet.create({
  title: { color: colors.ink, fontSize: 26, fontWeight: "900" },
  status: { color: colors.goldDark, fontSize: 16, fontWeight: "800" },
  text: { color: colors.ink, fontSize: 14 },
  panel: { gap: spacing.md },
  field: { gap: spacing.xs },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, minHeight: 48, padding: spacing.md, backgroundColor: colors.surface, color: colors.ink },
  error: { color: colors.danger },
});
