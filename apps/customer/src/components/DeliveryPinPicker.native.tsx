import { useState } from "react";
import { Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import MapView, { Marker, type LatLng } from "react-native-maps";
import { api } from "@/api/client";
import { useFeedback } from "@/components/FeedbackToast";
import { PrimaryButton } from "@/components/PrimaryButton";
import { Screen } from "@/components/Screen";
import { colors, radius, spacing } from "@/styles/theme";
import type { DeliveryPinPickerProps, PinUpdate } from "./DeliveryPinPicker";

const kathmandu = { latitude: 27.7172, longitude: 85.324 };
const mapAvailable = Platform.OS === "ios" ||
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient ||
  Constants.expoConfig?.extra?.androidMapsConfigured === true;

export function DeliveryPinPicker({ latitude, longitude, disabled, onConfirm }: DeliveryPinPickerProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<LatLng | null>(null);
  const [saving, setSaving] = useState(false);
  const showFeedback = useFeedback();
  const saved = latitude != null && longitude != null ? { latitude, longitude } : null;

  async function confirm() {
    if (!draft || saving) return;
    setSaving(true);
    const update: PinUpdate = { ...draft };
    if (draft.latitude !== latitude || draft.longitude !== longitude) {
      try {
        const place = await api.reverseGeocodeAddress(draft.latitude, draft.longitude);
        if (place.formattedAddress) update.line1 = place.formattedAddress;
        if (place.district) update.district = place.district;
        if (place.zone) update.zone = place.zone;
        if (place.pincode) update.pincode = place.pincode;
      } catch {
        showFeedback("Pin set. Check the written address before continuing.", "info");
      }
    }
    onConfirm(update);
    setOpen(false);
    setSaving(false);
  }

  if (!mapAvailable) return saved ? (
    <Pressable accessibilityRole="link" style={styles.action} onPress={() => void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${saved.latitude},${saved.longitude}`).catch(() => showFeedback("Could not open Maps.", "error"))}>
      <Text style={styles.actionText}>View delivery pin in Maps</Text>
    </Pressable>
  ) : null;

  return <>
    <Pressable accessibilityRole="button" disabled={disabled} style={styles.action} onPress={() => { setDraft(saved); setOpen(true); }}>
      <Text style={styles.actionText}>{saved ? "Adjust delivery pin" : "Set delivery pin on map"}</Text>
    </Pressable>
    <Modal visible={open} animationType="slide" onRequestClose={() => { if (!saving) setOpen(false); }}>
      {open && <Screen>
        <Text accessibilityRole="header" style={styles.title}>Delivery pin</Text>
        <View style={styles.mapFrame}>
          <MapView style={StyleSheet.absoluteFill} initialRegion={{ ...(saved ?? kathmandu), latitudeDelta: saved ? 0.012 : 0.12, longitudeDelta: saved ? 0.012 : 0.12 }}
            onPress={(event) => { if (!saving) setDraft(event.nativeEvent.coordinate); }}>
            {draft && <Marker coordinate={draft} title="Delivery pin" draggable={!saving} onDragEnd={(event) => setDraft(event.nativeEvent.coordinate)} />}
          </MapView>
        </View>
        {draft && <Text style={styles.coordinates}>{draft.latitude.toFixed(5)}, {draft.longitude.toFixed(5)}</Text>}
        <PrimaryButton disabled={!draft} loading={saving} onPress={() => void confirm()}>Confirm delivery pin</PrimaryButton>
        <PrimaryButton tone="light" disabled={saving} onPress={() => setOpen(false)}>Cancel</PrimaryButton>
      </Screen>}
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  action: { minHeight: 44, justifyContent: "center" },
  actionText: { color: colors.goldDark, fontWeight: "800" },
  title: { color: colors.ink, fontSize: 24, fontWeight: "900" },
  mapFrame: { height: 290, borderRadius: radius.sm, backgroundColor: colors.mist, overflow: "hidden" },
  coordinates: { color: colors.inkMuted, paddingHorizontal: spacing.xs },
});
