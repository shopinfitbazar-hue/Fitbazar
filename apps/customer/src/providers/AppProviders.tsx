import type { PropsWithChildren } from "react";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, InteractionManager, Pressable, StyleSheet, Text, View } from "react-native";
import { focusManager, QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ensureDailyStyleReminder, registerPushToken, subscribeToPushNotifications } from "@/services/push";
import { useAuthStore } from "@/state/auth";
import { useRecentlyViewed } from "@/state/recentlyViewed";
import { colors } from "@/styles/theme";
import { authenticateBiometric, isBiometricLockEnabled } from "@/services/biometrics";
import { setAuthExpiredHandler } from "@/api/client";
import { FeedbackProvider } from "@/components/FeedbackToast";

export function AppProviders({ children }: PropsWithChildren) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            gcTime: 10 * 60_000,
            retry: 2,
            refetchOnMount: false,
            refetchOnWindowFocus: true,
          },
        },
      }),
  );
  const [biometricState, setBiometricState] = useState<"checking" | "unlocked" | "locked">("checking");
  const hydrate = useAuthStore((state) => state.hydrate);
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const user = useAuthStore((state) => state.user);
  const hydrateRecentlyViewed = useRecentlyViewed((state) => state.hydrate);
  const userId = user?.id;
  const userRole = user?.role;

  useEffect(() => {
    void hydrate();
    void hydrateRecentlyViewed();
  }, [hydrate, hydrateRecentlyViewed]);

  useEffect(() => {
    focusManager.setFocused(AppState.currentState === "active");
    const subscription = AppState.addEventListener("change", (state) => {
      focusManager.setFocused(state === "active");
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!userId) return undefined;

    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;

    const register = async () => {
      const result = await registerPushToken();
      if (cancelled || result.status === "registered" || result.status === "permission-denied") return;

      attempts += 1;
      const delay = Math.min(5 * 60_000, 5_000 * (2 ** Math.min(attempts, 6)));
      retryTimer = setTimeout(() => void register(), delay);
    };

    const task = InteractionManager.runAfterInteractions(() => {
      retryTimer = setTimeout(() => void register(), 400);
    });
    const appStateSubscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      if (retryTimer) clearTimeout(retryTimer);
      attempts = 0;
      retryTimer = setTimeout(() => void register(), 600);
    });

    return () => {
      cancelled = true;
      task.cancel();
      appStateSubscription.remove();
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [userId]);

  useEffect(() => {
    if (!isHydrated) return;
    if (!userId) {
      setBiometricState("unlocked");
      return;
    }
    void isBiometricLockEnabled().then(async (enabled) => {
      if (!enabled) {
        setBiometricState("unlocked");
        return;
      }
      setBiometricState((await authenticateBiometric()) ? "unlocked" : "locked");
    });
  }, [isHydrated, userId]);

  useEffect(() => {
    setAuthExpiredHandler(() => {
      useAuthStore.setState({ user: null, error: "Your session expired. Please log in again." });
      queryClient.removeQueries({ predicate: (query) => String(query.queryKey[0]).startsWith("mobile-") && query.queryKey[0] !== "mobile-storefront" });
    });
    return () => setAuthExpiredHandler(undefined);
  }, [queryClient]);

  if (!isHydrated || biometricState === "checking") {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper }}>
        <ActivityIndicator color={colors.gold} />
      </View>
    );
  }

  if (biometricState === "locked") {
    return (
      <View style={styles.lockScreen}>
        <Text style={styles.lockTitle}>FitBazar is locked</Text>
        <Pressable accessibilityRole="button" onPress={() => void authenticateBiometric().then((success) => success && setBiometricState("unlocked"))} style={styles.unlockButton}>
          <Text style={styles.unlockText}>Unlock</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <SessionQueryCacheBridge identity={userId && userRole ? `${userId}:${userRole}` : null} />
        <FeedbackProvider>
          <PushNotificationBridge userId={userId} userRole={userRole} />
          {children}
        </FeedbackProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

function SessionQueryCacheBridge({ identity }: { identity: string | null }) {
  const queryClient = useQueryClient();
  const previousIdentity = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (previousIdentity.current !== undefined && previousIdentity.current !== identity) {
      queryClient.clear();
    }
    previousIdentity.current = identity;
  }, [identity, queryClient]);

  return null;
}

function PushNotificationBridge({ userId, userRole }: { userId?: string; userRole?: string }) {
  const queryClient = useQueryClient();

  useEffect(() => subscribeToPushNotifications((notification) => {
    void queryClient.invalidateQueries({ queryKey: ["mobile-notifications"] });
    void queryClient.invalidateQueries({ queryKey: ["mobile-orders"] });
    if (notification.request.content.data?.type === "DAILY_STYLE_REMINDER") {
      void queryClient.invalidateQueries({ queryKey: ["mobile-storefront"] });
    }
  }), [queryClient]);

  useEffect(() => {
    if (userId && userRole === "CUSTOMER") void ensureDailyStyleReminder().catch(() => undefined);
  }, [userId, userRole]);

  return null;
}

const styles = StyleSheet.create({
  lockScreen: { flex: 1, alignItems: "center", justifyContent: "center", gap: 18, backgroundColor: colors.paper, padding: 24 },
  lockTitle: { color: colors.ink, fontSize: 22, fontWeight: "900" },
  unlockButton: { minWidth: 140, minHeight: 46, alignItems: "center", justifyContent: "center", borderRadius: 8, backgroundColor: colors.ink },
  unlockText: { color: colors.surface, fontWeight: "900" },
});
