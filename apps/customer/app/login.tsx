import { useState } from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import iconAsset from "../assets/icon.png";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import Constants from "expo-constants";
import Ionicons from "@expo/vector-icons/Ionicons";
import { API_BASE_URL } from "@/api/client";
import { clearPendingGoogleOAuthState, createGoogleOAuthState, savePendingGoogleOAuthState, verifyPendingGoogleOAuthState } from "@/services/google-oauth";
import { useFeedback } from "@/components/FeedbackToast";
import { PrimaryButton } from "@/components/PrimaryButton";
import { Screen } from "@/components/Screen";
import { useAuthStore } from "@/state/auth";
import { colors, radius, spacing } from "@/styles/theme";

WebBrowser.maybeCompleteAuthSession();

const extra = Constants.expoConfig?.extra as { googleWebClientId?: string } | undefined;
const googleWebClientId = extra?.googleWebClientId?.trim() || "";
const googleMobileCallbackUrl = `${API_BASE_URL}/api/mobile/v1/auth/google/oauth-callback`;
const googleReturnUrl = "fitbazar://auth/google";

function buildGoogleAuthUrl(state: string) {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", googleWebClientId);
  url.searchParams.set("redirect_uri", googleMobileCallbackUrl);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("prompt", "select_account");
  url.searchParams.set("state", state);
  return url.toString();
}

function GoogleSignInButton() {
  const loginWithGoogleCode = useAuthStore((state) => state.loginWithGoogleCode);
  const isLoading = useAuthStore((state) => state.isLoading);
  const showFeedback = useFeedback();

  async function signIn() {
    const previousAccessToken = useAuthStore.getState().accessToken;
    try {
      if (!googleWebClientId) {
        throw new Error("Google sign-in is being configured. Please use email login for now.");
      }

      const state = createGoogleOAuthState();
      await savePendingGoogleOAuthState(state);
      const result = await WebBrowser.openAuthSessionAsync(buildGoogleAuthUrl(state), googleReturnUrl);
      if (result.type !== "success") {
        await clearPendingGoogleOAuthState(state);
        return;
      }

      const callback = new URL(result.url);
      const error = callback.searchParams.get("error");
      const code = callback.searchParams.get("code");
      const returnedState = callback.searchParams.get("state");
      if (error) throw new Error(error);
      if (returnedState !== state || !(await verifyPendingGoogleOAuthState(returnedState || undefined))) throw new Error("Google sign-in could not be verified. Please try again.");
      if (!code) throw new Error("Google did not return an authorization code.");

      await loginWithGoogleCode(code);
      const user = useAuthStore.getState().user;
      router.replace(user?.role === "VENDOR" ? "/(tabs)/vendor" : "/");
    } catch (error) {
      const auth = useAuthStore.getState();
      if (auth.user && auth.accessToken !== previousAccessToken) {
        const user = auth.user;
        router.replace(user.role === "VENDOR" ? "/(tabs)/vendor" : "/");
        return;
      }
      showFeedback(error instanceof Error ? error.message : "Google sign-in failed. Please try again.", "error");
    }
  }

  return (
    <Pressable
      accessibilityRole="button"
      disabled={isLoading}
      onPress={() => void signIn()}
      style={({ pressed }) => [styles.googleButton, pressed && styles.pressed]}
    >
      <Ionicons name="logo-google" color={colors.ink} size={20} />
      <Text style={styles.googleText}>Continue with Google</Text>
    </Pressable>
  );
}

export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const login = useAuthStore((state) => state.login);
  const isLoading = useAuthStore((state) => state.isLoading);
  const error = useAuthStore((state) => state.error);

  async function submit() {
    try {
      await login(email, password);
      const user = useAuthStore.getState().user;
      router.replace(user?.role === "VENDOR" ? "/(tabs)/vendor" : "/");
    } catch {
      // The auth store keeps the user-facing error for this form.
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.keyboard}>
      <Screen contentStyle={styles.screen}>
        <View style={styles.brand}>
          <Image alt="FitBazar logo" source={iconAsset} style={styles.brandMark} />
          <Text style={styles.logo}>FIT BAZAR</Text>
          <Text style={styles.subtitle}>Premium Style. Trusted Quality. Delivered to Nepal.</Text>
          <Text style={styles.signInHint}>Customers and vendors can use their existing FitBazar login.</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>Email</Text>
          <TextInput
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={colors.inkMuted}
            style={styles.input}
            value={email}
          />

          <Text style={styles.label}>Password</Text>
          <TextInput
            autoCapitalize="none"
            onChangeText={setPassword}
            placeholder="Password"
            placeholderTextColor={colors.inkMuted}
            secureTextEntry
            style={styles.input}
            value={password}
          />
          <Pressable accessibilityRole="button" onPress={() => router.push("/forgot-password")} style={styles.forgotLink}>
            <Text style={styles.forgotText}>Forgot password?</Text>
          </Pressable>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <PrimaryButton loading={isLoading} onPress={submit}>
            Login
          </PrimaryButton>
          <View style={styles.dividerRow}>
            <View style={styles.divider} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.divider} />
          </View>
          <GoogleSignInButton />
          <Pressable accessibilityRole="button" onPress={() => router.push("/signup")} style={styles.signupLink}>
            <Text style={styles.signupText}>New to FitBazar? <Text style={styles.signupStrong}>Create account</Text></Text>
          </Pressable>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  keyboard: {
    flex: 1,
  },
  screen: {
    flexGrow: 1,
    justifyContent: "center",
  },
  brand: {
    alignItems: "center",
    gap: spacing.sm,
  },
  brandMark: {
    width: 76,
    height: 76,
    borderRadius: radius.md,
  },
  logo: {
    color: colors.ink,
    fontSize: 32,
    fontWeight: "900",
    letterSpacing: 0,
  },
  subtitle: {
    color: colors.inkMuted,
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
  },
  signInHint: { color: colors.inkMuted, fontSize: 12, textAlign: "center" },
  form: {
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: spacing.lg,
  },
  label: {
    color: colors.ink,
    fontWeight: "900",
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.sm,
    color: colors.ink,
    paddingHorizontal: spacing.md,
  },
  error: {
    color: colors.danger,
    fontWeight: "700",
  },
  forgotLink: { minHeight: 30, alignSelf: "flex-end", justifyContent: "center" },
  forgotText: { color: colors.goldDark, fontSize: 13, fontWeight: "800" },
  dividerRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  divider: { flex: 1, height: 1, backgroundColor: colors.line },
  dividerText: { color: colors.inkMuted, fontSize: 12 },
  googleButton: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
  },
  googleText: { color: colors.ink, fontWeight: "900" },
  pressed: { opacity: 0.78 },
  signupLink: { minHeight: 38, alignItems: "center", justifyContent: "center" },
  signupText: { color: colors.inkMuted, textAlign: "center" },
  signupStrong: { color: colors.goldDark, fontWeight: "900" },
});
