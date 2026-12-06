import { useState } from "react";
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import * as Location from "expo-location";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AddressDto } from "@fitbazar/shared-types";
import { api } from "@/api/client";
import { AddressPlaceSearch } from "@/components/AddressPlaceSearch";
import { DeliveryPinPicker } from "@/components/DeliveryPinPicker";
import { useFeedback } from "@/components/FeedbackToast";
import { PhoneNumberInput } from "@/components/PhoneNumberInput";
import { PrimaryButton } from "@/components/PrimaryButton";
import { Screen } from "@/components/Screen";
import { colors, radius, spacing } from "@/styles/theme";

const blank: AddressDto = { label: "HOME", name: "", phone: "", line1: "", additionalDetails: "", zone: "Kathmandu", district: "Kathmandu", pincode: "", deliveryInstructions: "", latitude: null, longitude: null, isDefault: false };
const labels = [{ value: "HOME", title: "Home" }, { value: "WORK", title: "Work" }, { value: "OTHER", title: "Other" }] as const;

export default function AddressesScreen() {
  const client = useQueryClient();
  const showFeedback = useFeedback();
  const [form, setForm] = useState<AddressDto>(blank);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const addresses = useQuery({ queryKey: ["mobile-addresses"], queryFn: () => api.mobileAddresses() });
  const save = useMutation({
    mutationFn: () => editingId ? api.updateMobileAddress(editingId, form) : api.createMobileAddress(form),
    onSuccess: async () => { setForm(blank); setEditingId(null); showFeedback("Address saved.", "success"); await client.invalidateQueries({ queryKey: ["mobile-addresses"] }); },
    onError: (error) => showFeedback(error instanceof Error ? error.message : "Could not save this address.", "error"),
  });
  const makeDefault = useMutation({ mutationFn: (id: string) => api.updateMobileAddress(id, { isDefault: true }), onSuccess: () => client.invalidateQueries({ queryKey: ["mobile-addresses"] }) });
  const remove = useMutation({ mutationFn: (id: string) => api.deleteMobileAddress(id), onSuccess: () => client.invalidateQueries({ queryKey: ["mobile-addresses"] }) });

  async function useCurrentLocation() {
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") throw new Error("Location permission was not granted. You can search or enter the address manually.");
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;
      setForm((current) => ({ ...current, latitude, longitude }));
      const resolved = await api.reverseGeocodeAddress(latitude, longitude);
      setForm((current) => ({ ...current, line1: resolved.formattedAddress || current.line1, district: resolved.district || current.district, zone: resolved.zone || current.zone, pincode: resolved.pincode || current.pincode, latitude, longitude }));
    } catch (error) {
      showFeedback(error instanceof Error ? error.message : "Could not read your location. Enter your address manually.", "info");
    } finally { setLocating(false); }
  }

  function edit(address: AddressDto) {
    setEditingId(address.id || null);
    setForm({ ...blank, ...address });
  }

  function setText(field: keyof AddressDto, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  return <Screen contentStyle={styles.screen}>
    <Text style={styles.title}>Saved Addresses</Text>
    {addresses.data?.addresses.map((address) => <View key={address.id} style={styles.card}>
      <View style={styles.row}><Text style={styles.cardTitle}>{labels.find((item) => item.value === address.label)?.title || "Other"}</Text>{address.isDefault ? <Text style={styles.defaultText}>Default</Text> : null}</View>
      <Text style={styles.meta}>{address.name} · {address.phone}</Text>
      <Text style={styles.meta}>{address.line1}{address.additionalDetails ? `, ${address.additionalDetails}` : ""}</Text>
      <Text style={styles.meta}>{address.district}, {address.zone}{address.pincode ? ` · ${address.pincode}` : ""}</Text>
      {address.deliveryInstructions ? <Text style={styles.meta}>Note: {address.deliveryInstructions}</Text> : null}
      {address.latitude != null && address.longitude != null ? <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${address.latitude},${address.longitude}`)}><Text style={styles.link}>Open pin in Maps</Text></Pressable> : null}
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={() => edit(address)}><Text style={styles.link}>Edit</Text></Pressable>
        {!address.isDefault ? <Pressable accessibilityRole="button" onPress={() => address.id && makeDefault.mutate(address.id)}><Text style={styles.link}>Make default</Text></Pressable> : null}
        <Pressable accessibilityRole="button" onPress={() => address.id && remove.mutate(address.id)}><Text style={styles.remove}>Delete</Text></Pressable>
      </View>
    </View>)}
    <View style={styles.form}>
      <Text style={styles.formTitle}>{editingId ? "Edit address" : "Add address"}</Text>
      <View style={styles.labelRow}>{labels.map((item) => <Pressable accessibilityRole="radio" accessibilityState={{ checked: form.label === item.value }} key={item.value} onPress={() => setForm((current) => ({ ...current, label: item.value }))} style={[styles.labelButton, form.label === item.value && styles.labelSelected]}><Text style={[styles.labelText, form.label === item.value && styles.labelTextSelected]}>{item.title}</Text></Pressable>)}</View>
      <AddressPlaceSearch value={form.line1 || ""} onSelect={(place) => setForm((current) => ({ ...current, line1: place.line1, district: place.district || current.district, zone: place.zone || current.zone, pincode: place.pincode || current.pincode, latitude: place.latitude, longitude: place.longitude }))}/>
      <Pressable accessibilityRole="button" disabled={locating} onPress={() => void useCurrentLocation()} style={styles.locationButton}><Text style={styles.link}>{locating ? "Locating…" : "Use current location"}</Text></Pressable>
      <DeliveryPinPicker latitude={form.latitude} longitude={form.longitude} disabled={locating} onConfirm={(pin) => setForm((current) => ({ ...current, ...pin }))} />
      <TextInput onChangeText={(value) => setText("name", value)} placeholder="Recipient name" placeholderTextColor={colors.inkMuted} style={styles.input} value={form.name}/>
      <PhoneNumberInput value={form.phone || ""} onChange={(phone) => setText("phone", phone)}/>
      <TextInput onChangeText={(value) => setText("line1", value)} placeholder="Street address" placeholderTextColor={colors.inkMuted} style={styles.input} value={form.line1 || ""}/>
      <TextInput onChangeText={(value) => setText("additionalDetails", value)} placeholder="Building, floor or nearby landmark" placeholderTextColor={colors.inkMuted} style={styles.input} value={form.additionalDetails || ""}/>
      <View style={styles.twoColumns}><TextInput onChangeText={(value) => setText("district", value)} placeholder="District" placeholderTextColor={colors.inkMuted} style={[styles.input, styles.flex]} value={form.district}/><TextInput onChangeText={(value) => setText("zone", value)} placeholder="Province / zone" placeholderTextColor={colors.inkMuted} style={[styles.input, styles.flex]} value={form.zone}/></View>
      <TextInput keyboardType="number-pad" maxLength={12} onChangeText={(value) => setText("pincode", value)} placeholder="Postal code" placeholderTextColor={colors.inkMuted} style={styles.input} value={form.pincode || ""}/>
      <TextInput maxLength={500} onChangeText={(value) => setText("deliveryInstructions", value)} placeholder="Delivery instructions (optional)" placeholderTextColor={colors.inkMuted} style={[styles.input, styles.multiline]} value={form.deliveryInstructions || ""}/>
      <PrimaryButton loading={save.isPending} onPress={() => save.mutate()}>{editingId ? "Save changes" : "Save address"}</PrimaryButton>
      {editingId ? <Pressable accessibilityRole="button" onPress={() => { setForm(blank); setEditingId(null); }} style={styles.cancel}><Text style={styles.meta}>Cancel edit</Text></Pressable> : null}
    </View>
  </Screen>;
}

const styles = StyleSheet.create({
  screen: { paddingTop: spacing.sm, gap: spacing.md }, title: { color: colors.ink, fontSize: 26, fontWeight: "900" },
  card: { gap: spacing.xs, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, padding: spacing.lg },
  row: { flexDirection: "row", justifyContent: "space-between" }, cardTitle: { color: colors.ink, fontWeight: "900" }, defaultText: { color: colors.success, fontWeight: "900", fontSize: 12 }, meta: { color: colors.inkMuted, fontSize: 12 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.lg, marginTop: spacing.sm }, link: { color: colors.goldDark, fontWeight: "900", fontSize: 12 }, remove: { color: colors.danger, fontWeight: "900", fontSize: 12 },
  form: { gap: spacing.sm, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, padding: spacing.lg }, formTitle: { color: colors.ink, fontSize: 18, fontWeight: "900" },
  labelRow: { flexDirection: "row", gap: spacing.xs }, labelButton: { flex: 1, minHeight: 38, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm }, labelSelected: { borderColor: colors.goldDark, backgroundColor: colors.mist }, labelText: { color: colors.inkMuted, fontWeight: "800", fontSize: 12 }, labelTextSelected: { color: colors.goldDark },
  input: { minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, color: colors.ink, paddingHorizontal: 11, fontSize: 13 }, twoColumns: { flexDirection: "row", gap: spacing.sm }, flex: { flex: 1 }, multiline: { minHeight: 64, paddingTop: 10, textAlignVertical: "top" }, locationButton: { minHeight: 36, justifyContent: "center" }, hint: { color: colors.inkMuted, fontSize: 10 }, cancel: { alignItems: "center", padding: spacing.xs },
});
