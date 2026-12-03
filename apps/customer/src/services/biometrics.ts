import AsyncStorage from "@react-native-async-storage/async-storage";
import * as LocalAuthentication from "expo-local-authentication";

const BIOMETRIC_LOCK_KEY = "fitbazar.customer.biometricLock";

export async function isBiometricLockEnabled() {
  return (await AsyncStorage.getItem(BIOMETRIC_LOCK_KEY).catch(() => null)) === "enabled";
}

export async function getBiometricCapability() {
  const [hardware, enrolled] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
  ]);
  return hardware && enrolled;
}

export async function authenticateBiometric() {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: "Unlock FitBazar",
    cancelLabel: "Cancel",
    disableDeviceFallback: false,
  });
  return result.success;
}

export async function setBiometricLockEnabled(enabled: boolean) {
  if (enabled) {
    if (!(await getBiometricCapability())) throw new Error("Set up fingerprint or face unlock on this device first.");
    if (!(await authenticateBiometric())) return false;
    await AsyncStorage.setItem(BIOMETRIC_LOCK_KEY, "enabled");
    return true;
  }
  await AsyncStorage.removeItem(BIOMETRIC_LOCK_KEY);
  return true;
}
