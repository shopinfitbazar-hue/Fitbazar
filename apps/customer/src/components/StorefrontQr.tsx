import { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { toQR } from "toqr";
import { API_BASE_URL } from "@/api/client";
import { colors, radius, spacing } from "@/styles/theme";

export function StorefrontQr({ shopId, shopName, onShare }: { shopId: string; shopName: string; onShare: (url: string) => void }) {
  const qr = useMemo(() => {
    const url = new URL(`/s/${encodeURIComponent(shopId)}`, API_BASE_URL).toString();
    const matrix = toQR(url);
    const modules = Math.sqrt(matrix.length);
    const size = modules + 8;
    const path: string[] = [];
    matrix.forEach((on, index) => {
      if (!on) return;
      const x = index % modules + 4;
      const y = Math.floor(index / modules) + 4;
      path.push(`M${x} ${y}h1v1h-1z`);
    });
    return { url, size, path: path.join("") };
  }, [shopId]);

  return <View style={styles.panel}>
    <View style={styles.copy}><Text style={styles.title}>Storefront QR</Text><Text style={styles.description}>Scan to open {shopName}'s FitBazar shop.</Text></View>
    <Svg accessibilityRole="image" accessibilityLabel={`${shopName} storefront QR code`} width={176} height={176} viewBox={`0 0 ${qr.size} ${qr.size}`} style={styles.qr}>
      <Rect width={qr.size} height={qr.size} fill="#ffffff" />
      <Path d={qr.path} fill={colors.ink} />
    </Svg>
    <Pressable accessibilityRole="button" onPress={() => onShare(qr.url)} style={styles.shareButton}>
      <Text style={styles.shareText}>Share shop link</Text>
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  panel: { alignItems: "center", gap: spacing.sm, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.paper, padding: spacing.md },
  copy: { alignSelf: "stretch", gap: 3 },
  title: { color: colors.ink, fontSize: 13, fontWeight: "900" },
  description: { color: colors.inkMuted, fontSize: 11, lineHeight: 16 },
  qr: { alignSelf: "center" },
  shareButton: { minHeight: 40, justifyContent: "center", alignSelf: "stretch", borderRadius: radius.sm, backgroundColor: colors.ink, paddingHorizontal: spacing.md },
  shareText: { color: colors.surface, fontSize: 12, fontWeight: "900", textAlign: "center" },
});
