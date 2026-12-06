import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import * as Crypto from "expo-crypto";
import { api } from "@/api/client";
import { colors, radius, spacing } from "@/styles/theme";

type SelectedPlace = { line1: string; district: string; zone: string; pincode: string; latitude: number; longitude: number };

export function AddressPlaceSearch({ value, onSelect }: { value: string; onSelect: (place: SelectedPlace) => void }) {
  const [query, setQuery] = useState(value);
  const [suggestions, setSuggestions] = useState<Array<{ placeId: string; description: string; mainText: string; secondaryText: string }>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sessionToken = useRef(Crypto.randomUUID());

  useEffect(() => { setQuery(value); }, [value]);
  useEffect(() => {
    if (query.trim().length < 3) { setSuggestions([]); setError(""); return; }
    let active = true;
    const timer = setTimeout(async () => {
      setBusy(true);
      try {
        const result = await api.searchAddressPlaces(query.trim(), sessionToken.current);
        if (active) { setSuggestions(result.suggestions); setError(""); }
      } catch (caught) {
        if (active) { setSuggestions([]); setError(caught instanceof Error ? caught.message : "Mapped search is unavailable. Enter your address manually."); }
      } finally { if (active) setBusy(false); }
    }, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [query]);

  async function choose(placeId: string) {
    setSuggestions([]);
    setBusy(true);
    try {
      const { place } = await api.getAddressPlace(placeId);
      const latitude = place.location?.latitude;
      const longitude = place.location?.longitude;
      if (typeof latitude !== "number" || typeof longitude !== "number") throw new Error("This place did not return a map pin. Enter the address manually.");
      const resolved = await api.reverseGeocodeAddress(latitude, longitude).catch(() => null);
      const selected = {
        line1: place.formattedAddress || resolved?.formattedAddress || "",
        district: resolved?.district || "",
        zone: resolved?.zone || "",
        pincode: resolved?.pincode || "",
        latitude,
        longitude,
      };
      setQuery(selected.line1);
      onSelect(selected);
      sessionToken.current = Crypto.randomUUID();
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not select this mapped place.");
    } finally { setBusy(false); }
  }

  return <View style={styles.wrap}>
    <Text style={styles.label}>Search a mapped place</Text>
    <TextInput accessibilityLabel="Search address on Google Maps" autoComplete="street-address" onChangeText={setQuery} placeholder="Street, area, building or landmark" placeholderTextColor={colors.inkMuted} style={styles.input} value={query}/>
    {busy ? <Text style={styles.hint}>Searching Google Maps…</Text> : null}
    {error ? <Text accessibilityRole="alert" style={styles.hint}>{error}</Text> : null}
    {suggestions.length ? <View style={styles.list}>
      {suggestions.map((item) => <Pressable accessibilityRole="button" key={item.placeId} onPress={() => void choose(item.placeId)} style={styles.suggestion}>
        <Text numberOfLines={1} style={styles.main}>{item.mainText}</Text>
        <Text numberOfLines={1} style={styles.secondary}>{item.secondaryText}</Text>
      </Pressable>)}
      <Text style={styles.attribution}>Google Maps</Text>
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  label: { color: colors.inkMuted, fontSize: 11, fontWeight: "800" },
  input: { minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.paper, paddingHorizontal: 11, color: colors.ink, fontSize: 14 },
  hint: { color: colors.inkMuted, fontSize: 11 },
  list: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, overflow: "hidden", backgroundColor: colors.surface },
  suggestion: { minHeight: 49, justifyContent: "center", gap: 2, paddingHorizontal: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.line },
  main: { color: colors.ink, fontSize: 12, fontWeight: "800" },
  secondary: { color: colors.inkMuted, fontSize: 10 },
  attribution: { alignSelf: "flex-end", paddingHorizontal: 8, paddingVertical: 4, color: colors.inkMuted, fontSize: 9, fontWeight: "800" },
});
