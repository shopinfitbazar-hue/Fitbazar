import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { CartSavingsNudgeDto } from "@fitbazar/shared-types";
import { colors, radius, shadow, spacing } from "@/styles/theme";

type CartSavingsNudgeProps = {
  nudge?: CartSavingsNudgeDto;
  loading?: boolean;
  onApplyCoupon?: (code: string) => void;
};

export function CartSavingsNudge({ nudge, loading = false, onApplyCoupon }: CartSavingsNudgeProps) {
  if (!nudge && !loading) return null;

  const progressPct = nudge ? Math.min(100, Math.max(nudge.progressPct > 0 ? 5 : 0, nudge.progressPct)) : 22;
  const canApplyCoupon = Boolean(nudge?.couponCode && onApplyCoupon);

  return (
    <View style={styles.strip}>
      <View style={styles.row}>
        <View style={[styles.iconWrap, nudge?.unlocked && styles.iconUnlocked]}>
          <Ionicons name={nudge?.unlocked ? "checkmark" : "sparkles"} size={16} color={nudge?.unlocked ? colors.surface : colors.ink} />
        </View>
        <View style={styles.copy}>
          <Text numberOfLines={1} style={styles.title}>
            {nudge?.headline || "Finding your best cart saving..."}
          </Text>
          {nudge?.message ? <Text numberOfLines={1} style={styles.message}>{nudge.message}</Text> : null}
        </View>
        {canApplyCoupon ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => nudge?.couponCode && onApplyCoupon?.(nudge.couponCode)}
            style={({ pressed }) => [styles.action, pressed && styles.pressed]}
          >
            <Text style={styles.actionText}>Apply</Text>
          </Pressable>
        ) : null}
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, nudge?.unlocked && styles.progressUnlocked, { width: `${progressPct}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    gap: 8,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(185,135,69,0.28)",
    borderRadius: radius.sm,
    backgroundColor: "#FFF9ED",
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    ...shadow,
  },
  row: { minHeight: 36, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  iconWrap: { width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: 16, backgroundColor: colors.gold },
  iconUnlocked: { backgroundColor: colors.success },
  copy: { flex: 1, minWidth: 0 },
  title: { color: colors.ink, fontSize: 13, fontWeight: "900", lineHeight: 18 },
  message: { color: colors.inkMuted, fontSize: 10, lineHeight: 14 },
  progressTrack: { height: 5, overflow: "hidden", borderRadius: 999, backgroundColor: "rgba(16,24,39,0.09)" },
  progressFill: { height: "100%", borderRadius: 999, backgroundColor: colors.gold },
  progressUnlocked: { backgroundColor: colors.success },
  action: { minHeight: 32, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, backgroundColor: colors.ink, paddingHorizontal: 12 },
  actionText: { color: colors.surface, fontSize: 11, fontWeight: "900" },
  pressed: { opacity: 0.86 },
});
