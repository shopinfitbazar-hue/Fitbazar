import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { productSocialLinks } from "@fitbazar/shared-utils";
import { useFeedback } from "@/components/FeedbackToast";
import { colors, spacing } from "@/styles/theme";

export function ProductSocialLinks({ name, whatsapp, tiktok, productTikTok, compact = false }: {
  name: string;
  whatsapp?: string | null;
  tiktok?: string | null;
  productTikTok?: string | null;
  compact?: boolean;
}) {
  const feedback = useFeedback();
  const links = productSocialLinks(whatsapp, productTikTok, tiktok);
  if (!links.whatsapp && !links.tiktok) return null;
  return <View style={styles.row}>
    {([
      { label: "WhatsApp", icon: "logo-whatsapp", url: links.whatsapp },
      { label: "TikTok", icon: "logo-tiktok", url: links.tiktok },
    ] as const).map(({ label, icon, url }) => url && (
      <Pressable key={label} accessibilityRole="link" accessibilityLabel={`${label} for ${name}`} style={styles.link} onPress={(event) => {
        event.stopPropagation();
        void Linking.openURL(url).catch(() => feedback(`Could not open ${label}.`, "error"));
      }}>
        <Ionicons name={icon} size={18} color={label === "WhatsApp" ? colors.success : colors.ink} />
        {!compact && <Text style={styles.label}>{label}</Text>}
      </Pressable>
    ))}
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  link: { minHeight: 44, minWidth: 44, paddingHorizontal: spacing.sm, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.xs },
  label: { color: colors.ink, fontWeight: "700", fontSize: 13 },
});
