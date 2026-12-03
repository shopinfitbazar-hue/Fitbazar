import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import { createFitBazarApiClient } from "@fitbazar/shared-api";
import type { MobileAuthResponse, MobileSessionUser } from "@fitbazar/shared-types";

export const tokenKeys = {
  access: "fitbazar.customer.accessToken",
  refresh: "fitbazar.customer.refreshToken",
  device: "fitbazar.customer.deviceId",
  profile: "fitbazar.customer.profile",
};

const extra = Constants.expoConfig?.extra as { apiBaseUrl?: string } | undefined;

export const API_BASE_URL = (extra?.apiBaseUrl || "http://localhost:3000").replace(/\/$/, "");

let refreshPromise: Promise<string | null> | null = null;
let authExpiredHandler: (() => void) | undefined;

export function setAuthExpiredHandler(handler: (() => void) | undefined) {
  authExpiredHandler = handler;
}

export async function readAccessToken() {
  return SecureStore.getItemAsync(tokenKeys.access).catch(() => null);
}

export async function readRefreshToken() {
  return SecureStore.getItemAsync(tokenKeys.refresh).catch(() => null);
}

export async function writeTokens(input: { accessToken: string; refreshToken: string }) {
  await Promise.all([
    SecureStore.setItemAsync(tokenKeys.access, input.accessToken),
    SecureStore.setItemAsync(tokenKeys.refresh, input.refreshToken),
  ]);
}

export async function readStoredUser() {
  const raw = await SecureStore.getItemAsync(tokenKeys.profile).catch(() => null);
  if (!raw) return null;

  try {
    const user = JSON.parse(raw) as MobileSessionUser;
    return user?.id && user?.email ? user : null;
  } catch {
    return null;
  }
}

export async function writeStoredUser(user: MobileSessionUser) {
  await SecureStore.setItemAsync(tokenKeys.profile, JSON.stringify(user));
}

export async function clearTokens() {
  await Promise.all([
    SecureStore.deleteItemAsync(tokenKeys.access).catch(() => undefined),
    SecureStore.deleteItemAsync(tokenKeys.refresh).catch(() => undefined),
    SecureStore.deleteItemAsync(tokenKeys.profile).catch(() => undefined),
  ]);
}

export async function getDeviceId() {
  const existing = await SecureStore.getItemAsync(tokenKeys.device).catch(() => null);
  if (existing) return existing;
  const random = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  const deviceId = `customer:${random}`;
  await SecureStore.setItemAsync(tokenKeys.device, deviceId);
  return deviceId;
}

async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const refreshToken = await readRefreshToken();
    if (!refreshToken) return null;

    const response = await fetch(`${API_BASE_URL}/api/mobile/v1/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken, deviceId: await getDeviceId() }),
    });

    if (!response.ok) {
      if (response.status !== 401 && response.status !== 403) return null;
      await clearTokens();
      authExpiredHandler?.();
      return null;
    }

    const session = (await response.json()) as MobileAuthResponse;
    await writeTokens(session);
    return session.accessToken;
  })().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

export const api = createFitBazarApiClient({
  baseUrl: API_BASE_URL,
  getAccessToken: readAccessToken,
  refreshAccessToken,
});
