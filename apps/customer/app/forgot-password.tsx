import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import { useFeedback } from "@/components/FeedbackToast";
import { PrimaryButton } from "@/components/PrimaryButton";
import { ProductSocialLinks } from "@/components/ProductSocialLinks";
import { Screen } from "@/components/Screen";
import { colors, radius, spacing } from "@/styles/theme";

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState("");
  const showFeedback = useFeedback();
  const support = useQuery({ queryKey: ["support-contacts"], queryFn: () => api.get<{ supportWhatsApp?: string | null; supportTikTok?: string | null }>("/api/site-settings"), staleTime: 300_000 });
  const requestReset = useMutation({
    mutationFn: () => api.post<{ success: true; message: string }>("/api/auth/forgot-password", { email: email.trim() }),
    onSuccess: (response) => {
      showFeedback(response.message, "success");
      router.back();
    },
    onError: (error) => showFeedback(error instanceof Error ? error.message : "Password reset is unavailable.", "error"),
  });

  return (
    <Screen contentStyle={styles.screen}>
      <View style={styles.heading}>
        <Text style={styles.title}>Reset your password</Text>
        <Text style={styles.subtitle}>Enter the email used for your FitBazar account. We will send the same secure reset link used by the website.</Text>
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
        <PrimaryButton disabled={!email.trim()} loading={requestReset.isPending} onPress={() => requestReset.mutate()}>
          Send Reset Link
        </PrimaryButton>
      </View>
      <ProductSocialLinks name="Fit Bazar support" whatsapp={support.data?.supportWhatsApp} tiktok={support.data?.supportTikTok} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { justifyContent: "center" },
  heading: { gap: spacing.sm },
  title: { color: colors.ink, fontSize: 25, fontWeight: "900" },
  subtitle: { color: colors.inkMuted, lineHeight: 22 },
  form: { gap: spacing.md, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, padding: spacing.lg },
  label: { color: colors.ink, fontWeight: "900" },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, color: colors.ink, paddingHorizontal: spacing.md },
});
