import { useEffect, useState } from "react";
import { AppState, Linking, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { useFeedback } from "@/components/FeedbackToast";
import { Screen } from "@/components/Screen";
import { colors, radius, spacing } from "@/styles/theme";
import { getBiometricCapability, isBiometricLockEnabled, setBiometricLockEnabled } from "@/services/biometrics";
import { registerPushToken, type PushRegistrationResult } from "@/services/push";

export default function SettingsScreen() {
  const showFeedback = useFeedback();
  const appVersion = Constants.expoConfig?.version || "0.1.11";
  const buildNumber = Constants.expoConfig?.android?.versionCode ?? 12;
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [pushState, setPushState] = useState<PushRegistrationResult | null>(null);
  const [isConnectingPush, setIsConnectingPush] = useState(false);

  useEffect(() => {
    const refreshPermission = () => void Promise.all([getBiometricCapability(), isBiometricLockEnabled(), Notifications.getPermissionsAsync()]).then(([available, enabled, permission]) => {
      setBiometricAvailable(available);
      setBiometricEnabled(enabled);
      setNotificationsEnabled(permission.granted);
    });
    refreshPermission();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshPermission();
    });
    return () => subscription.remove();
  }, []);

  async function toggleBiometric(enabled: boolean) {
    try {
      const changed = await setBiometricLockEnabled(enabled);
      if (changed) setBiometricEnabled(enabled);
    } catch (error) {
      showFeedback(error instanceof Error ? error.message : "Please check your device security settings.", "error");
    }
  }

  async function toggleNotifications(enabled: boolean) {
    if (enabled) {
      await connectPush();
      return;
    }
    await Linking.openSettings();
  }

  async function connectPush() {
    setIsConnectingPush(true);
    const result = await registerPushToken();
    setPushState(result);
    setNotificationsEnabled(result.status !== "permission-denied");
    setIsConnectingPush(false);
    showFeedback(result.message, result.status === "registered" ? "success" : "error");
    if (result.status === "permission-denied") await Linking.openSettings();
  }

  return (
    <Screen contentStyle={styles.screen}>
      <Text style={styles.title}>Settings</Text>
      <View style={styles.panel}>
        <View style={styles.row}>
          <View style={styles.copy}><Text style={styles.label}>Biometric app lock</Text><Text style={styles.meta}>{biometricAvailable ? "Use your device security to unlock FitBazar." : "No enrolled biometric was found."}</Text></View>
          <Switch accessibilityLabel="Biometric app lock" disabled={!biometricAvailable} onValueChange={(value) => void toggleBiometric(value)} thumbColor={biometricEnabled ? colors.gold : colors.surface} trackColor={{ false: colors.line, true: colors.ink }} value={biometricEnabled} />
        </View>
        <View style={styles.row}>
          <View style={styles.copy}>
            <Text style={styles.label}>Push notifications</Text>
            <Text style={styles.meta}>Order, delivery, offer, and support updates.</Text>
            {pushState ? (
              <Text style={[styles.pushStatus, pushState.status === "registered" ? styles.pushSuccess : styles.pushError]}>
                {pushState.message}
              </Text>
            ) : null}
            {notificationsEnabled ? (
              <Pressable accessibilityRole="button" disabled={isConnectingPush} onPress={() => void connectPush()}>
                <Text style={styles.reconnect}>{isConnectingPush ? "Connecting..." : "Verify connection"}</Text>
              </Pressable>
            ) : null}
          </View>
          <Switch accessibilityLabel="Push notifications" onValueChange={(value) => void toggleNotifications(value)} thumbColor={notificationsEnabled ? colors.gold : colors.surface} trackColor={{ false: colors.line, true: colors.ink }} value={notificationsEnabled} />
        </View>
        <View style={styles.versionRow}>
          <Text style={styles.versionText}>FitBazar customer app v{appVersion} (build {buildNumber})</Text>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { paddingTop: spacing.sm },
  title: { color: colors.ink, fontSize: 26, fontWeight: "900" },
  panel: { overflow: "hidden", borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface },
  row: { minHeight: 78, flexDirection: "row", alignItems: "center", gap: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.line, padding: spacing.lg },
  copy: { flex: 1, gap: spacing.xs },
  label: { color: colors.ink, fontWeight: "900" },
  meta: { color: colors.inkMuted, fontSize: 12, lineHeight: 18 },
  pushStatus: { marginTop: 2, fontSize: 11, fontWeight: "800", lineHeight: 16 },
  pushSuccess: { color: colors.success },
  pushError: { color: colors.danger },
  reconnect: { color: colors.goldDark, fontSize: 12, fontWeight: "900", lineHeight: 20 },
  versionRow: { minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.lg },
  versionText: { color: colors.inkMuted, fontSize: 12, fontWeight: "700" },
});
