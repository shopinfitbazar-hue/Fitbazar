import { useEffect, useMemo, useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors, radius, spacing } from "@/styles/theme";

const countries = [
  { name: "Nepal", flag: "🇳🇵", code: "977" }, { name: "India", flag: "🇮🇳", code: "91" },
  { name: "Bangladesh", flag: "🇧🇩", code: "880" }, { name: "Bhutan", flag: "🇧🇹", code: "975" },
  { name: "Sri Lanka", flag: "🇱🇰", code: "94" }, { name: "Pakistan", flag: "🇵🇰", code: "92" },
  { name: "China", flag: "🇨🇳", code: "86" }, { name: "Japan", flag: "🇯🇵", code: "81" },
  { name: "South Korea", flag: "🇰🇷", code: "82" }, { name: "Thailand", flag: "🇹🇭", code: "66" },
  { name: "Singapore", flag: "🇸🇬", code: "65" }, { name: "Malaysia", flag: "🇲🇾", code: "60" },
  { name: "Indonesia", flag: "🇮🇩", code: "62" }, { name: "Philippines", flag: "🇵🇭", code: "63" },
  { name: "United Arab Emirates", flag: "🇦🇪", code: "971" }, { name: "Qatar", flag: "🇶🇦", code: "974" },
  { name: "Saudi Arabia", flag: "🇸🇦", code: "966" }, { name: "United Kingdom", flag: "🇬🇧", code: "44" },
  { name: "United States", flag: "🇺🇸", code: "1" }, { name: "Canada", flag: "🇨🇦", code: "1" },
  { name: "Australia", flag: "🇦🇺", code: "61" }, { name: "New Zealand", flag: "🇳🇿", code: "64" },
  { name: "Germany", flag: "🇩🇪", code: "49" }, { name: "France", flag: "🇫🇷", code: "33" },
  { name: "Hong Kong", flag: "🇭🇰", code: "852" }, { name: "Myanmar", flag: "🇲🇲", code: "95" },
];

function detectCountry(value: string) {
  if (!value.startsWith("+")) return countries[0];
  const digits = value.slice(1).replace(/\D/g, "");
  return [...countries].sort((a, b) => b.code.length - a.code.length).find((item) => digits.startsWith(item.code)) || countries[0];
}

export function PhoneNumberInput({ value, onChange, placeholder = "98XXXXXXXX" }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  const [countryCode, setCountryCode] = useState(detectCountry(value).code);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const country = useMemo(() => countries.find((item) => item.code === countryCode) || countries[0], [countryCode]);
  const digits = value.replace(/\D/g, "");
  const local = value.startsWith("+") && digits.startsWith(country.code) ? digits.slice(country.code.length) : digits;
  const filtered = countries.filter((item) => `${item.name} ${item.code}`.toLowerCase().includes(query.trim().toLowerCase()));

  useEffect(() => {
    if (value.startsWith("+")) setCountryCode(detectCountry(value).code);
  }, [value]);

  function choose(item: (typeof countries)[number]) {
    setCountryCode(item.code);
    onChange(local ? `+${item.code}${local}` : "");
    setQuery("");
    setOpen(false);
  }

  return <>
    <View style={styles.field}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Country code ${country.name}, plus ${country.code}`} onPress={() => setOpen(true)} style={styles.countryButton}>
        <Text style={styles.countryLabel}>{country.flag} +{country.code}</Text>
      </Pressable>
      <TextInput accessibilityLabel="Phone number" value={local} onChangeText={(text) => {
        const next = text.replace(/\D/g, "").slice(0, 15);
        onChange(next ? `+${country.code}${next}` : "");
      }} keyboardType="phone-pad" autoComplete="tel-national" maxLength={15} placeholder={placeholder} placeholderTextColor={colors.inkMuted} style={styles.input}/>
    </View>
    <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
      <View style={styles.modalBackdrop}><View style={styles.sheet}>
        <View style={styles.sheetHeader}><Text style={styles.sheetTitle}>Choose country</Text><Pressable accessibilityRole="button" accessibilityLabel="Close country list" onPress={() => setOpen(false)}><Text style={styles.close}>Close</Text></Pressable></View>
        <TextInput autoFocus accessibilityLabel="Search countries" value={query} onChangeText={setQuery} placeholder="Search country or code" placeholderTextColor={colors.inkMuted} style={styles.search}/>
        <FlatList keyboardShouldPersistTaps="handled" data={filtered} keyExtractor={(item, index) => `${item.code}-${item.name}-${index}`} renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => choose(item)} style={styles.countryRow}><Text style={styles.flag}>{item.flag}</Text><Text style={styles.countryName}>{item.name}</Text><Text style={styles.dialCode}>+{item.code}</Text></Pressable>} ListEmptyComponent={<Text style={styles.noCountries}>No matching countries</Text>}/>
      </View></View>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  field: { minHeight: 48, flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface },
  countryButton: { minHeight: 46, justifyContent: "center", borderRightWidth: 1, borderRightColor: colors.line, paddingHorizontal: spacing.md },
  countryLabel: { color: colors.ink, fontSize: 13, fontWeight: "800" },
  input: { flex: 1, minWidth: 0, color: colors.ink, paddingHorizontal: spacing.md, paddingVertical: 10 },
  modalBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(10,17,31,0.55)" },
  sheet: { maxHeight: "82%", gap: spacing.md, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, backgroundColor: colors.surface, padding: spacing.lg },
  sheetHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sheetTitle: { color: colors.ink, fontSize: 18, fontWeight: "900" },
  close: { color: colors.goldDark, fontWeight: "800" },
  search: { minHeight: 46, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, color: colors.ink, paddingHorizontal: spacing.md },
  countryRow: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.line },
  flag: { width: 28, fontSize: 20 },
  countryName: { flex: 1, color: colors.ink, fontSize: 14, fontWeight: "700" },
  dialCode: { color: colors.inkMuted, fontSize: 13, fontWeight: "700" },
  noCountries: { paddingVertical: spacing.lg, color: colors.inkMuted, textAlign: "center" },
});
