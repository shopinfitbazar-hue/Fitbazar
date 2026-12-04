import { useEffect, useRef } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useFeedback } from "@/components/FeedbackToast";
import { verifyPendingGoogleOAuthState } from "@/services/google-oauth";
import { useAuthStore } from "@/state/auth";
import { colors, spacing } from "@/styles/theme";

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default function GoogleAuthCallbackScreen() {
  const params = useLocalSearchParams<{ code?: string; state?: string; error?: string }>();
  const handled = useRef(false);
  const queryClient = useQueryClient();
  const loginWithGoogleCode = useAuthStore((state) => state.loginWithGoogleCode);
  const showFeedback = useFeedback();

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;

    const code = firstParam(params.code);
    const state = firstParam(params.state);
    const error = firstParam(params.error);
    const previousAccessToken = useAuthStore.getState().accessToken;

    async function complete() {
      try {
        if (error) throw new Error(error);
        if (!code) throw new Error("Google did not return a login code.");
        if (!(await verifyPendingGoogleOAuthState(state))) throw new Error("Google sign-in could not be verified. Please try again.");

        if (!useAuthStore.getState().user) await loginWithGoogleCode(code);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["mobile-cart"] }),
          queryClient.invalidateQueries({ queryKey: ["mobile-wishlist"] }),
          queryClient.invalidateQueries({ queryKey: ["mobile-orders"] }),
        ]);
        const user = useAuthStore.getState().user;
        router.replace(user?.role === "VENDOR" ? "/(tabs)/vendor" : "/");
      } catch (caught) {
        const auth = useAuthStore.getState();
        if (auth.user && auth.accessToken !== previousAccessToken) {
          const user = auth.user;
          router.replace(user?.role === "VENDOR" ? "/(tabs)/vendor" : "/");
          return;
        }
        showFeedback(caught instanceof Error ? caught.message : "Google sign-in failed. Please try again.", "error");
        router.replace("/login");
      }
    }

    void complete();
  }, [loginWithGoogleCode, params.code, params.error, params.state, queryClient, showFeedback]);

  return (
    <View style={styles.screen}>
      <ActivityIndicator color={colors.gold} />
      <Text style={styles.text}>Signing you in with Google...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md, backgroundColor: colors.paper, padding: spacing.xl },
  text: { color: colors.ink, fontWeight: "900" },
});
