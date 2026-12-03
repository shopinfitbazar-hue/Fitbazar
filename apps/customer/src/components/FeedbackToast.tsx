import type { PropsWithChildren } from "react";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { colors, radius, shadow, spacing } from "@/styles/theme";

type FeedbackTone = "success" | "error" | "info";

type FeedbackState = {
  message: string;
  tone: FeedbackTone;
};

const FeedbackContext = createContext<(message: string, tone?: FeedbackTone) => void>(() => undefined);

const toneColor: Record<FeedbackTone, string> = {
  success: colors.gold,
  error: "#F9B4AA",
  info: colors.gold,
};

const toneIcon: Record<FeedbackTone, keyof typeof Ionicons.glyphMap> = {
  success: "checkmark-circle",
  error: "alert-circle",
  info: "information-circle",
};

export function FeedbackProvider({ children }: PropsWithChildren) {
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const translateY = useRef(new Animated.Value(28)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const timerRef = useRef<ReturnType<typeof setTimeout>>();

  const hide = useCallback(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 0, duration: 150, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 18, duration: 150, useNativeDriver: true }),
    ]).start(() => setFeedback(null));
  }, [opacity, translateY]);

  const showFeedback = useCallback((message: string, tone: FeedbackTone = "info") => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setFeedback({ message, tone });
    translateY.setValue(22);
    opacity.setValue(0);
    Animated.parallel([
      Animated.spring(translateY, { toValue: 0, damping: 18, stiffness: 230, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }),
    ]).start();
    timerRef.current = setTimeout(hide, 2600);
  }, [hide, opacity, translateY]);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  return (
    <FeedbackContext.Provider value={showFeedback}>
      {children}
      {feedback ? (
        <View pointerEvents="box-none" style={styles.layer}>
          <Animated.View
            accessibilityLiveRegion="polite"
            style={[
              styles.toast,
              { borderColor: toneColor[feedback.tone], opacity, transform: [{ translateY }] },
            ]}
          >
            <View style={styles.iconWrap}>
              <Ionicons name={toneIcon[feedback.tone]} size={21} color={toneColor[feedback.tone]} />
            </View>
            <Text numberOfLines={3} style={styles.message}>{feedback.message}</Text>
            <Pressable accessibilityLabel="Dismiss message" accessibilityRole="button" hitSlop={12} onPress={hide}>
              <Ionicons name="close" size={20} color="rgba(255,255,255,0.76)" />
            </Pressable>
          </Animated.View>
        </View>
      ) : null}
    </FeedbackContext.Provider>
  );
}

export function useFeedback() {
  return useContext(FeedbackContext);
}

const styles = StyleSheet.create({
  layer: {
    position: "absolute",
    right: spacing.md,
    top: 58,
    left: spacing.md,
    zIndex: 1000,
    alignItems: "center",
  },
  toast: {
    width: "100%",
    maxWidth: 460,
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.gold,
    borderRadius: radius.sm,
    backgroundColor: colors.ink,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    ...shadow,
  },
  iconWrap: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  message: {
    flex: 1,
    color: colors.surface,
    fontSize: 14,
    fontWeight: "800",
    lineHeight: 19,
  },
});
