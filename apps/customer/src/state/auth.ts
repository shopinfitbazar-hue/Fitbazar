import { create } from "zustand";
import type { MobileAuthResponse, MobileSessionUser } from "@fitbazar/shared-types";
import {
  api,
  clearTokens,
  getDeviceId,
  readAccessToken,
  readRefreshToken,
  readStoredUser,
  writeStoredUser,
  writeTokens,
} from "@/api/client";

type AuthState = {
  user: MobileSessionUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  isHydrated: boolean;
  isLoading: boolean;
  error: string | null;
  hydrate: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (input: { name: string; email: string; phone?: string; password: string; confirmPassword: string }) => Promise<void>;
  loginWithGoogle: (idToken: string) => Promise<void>;
  loginWithGoogleCode: (code: string) => Promise<void>;
  logout: () => Promise<void>;
};

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong.";
}

async function storeSession(response: MobileAuthResponse) {
  await Promise.all([
    writeTokens({
      accessToken: response.accessToken,
      refreshToken: response.refreshToken,
    }),
    writeStoredUser(response.user),
  ]);
}

function isRejectedSession(error: unknown) {
  if (!error || typeof error !== "object" || !("status" in error)) return false;
  const status = Number((error as { status?: unknown }).status);
  return status === 401 || status === 403;
}

const googleCodeExchanges = new Map<string, Promise<void>>();
const completedGoogleCodes = new Set<string>();

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  accessToken: null,
  refreshToken: null,
  isHydrated: false,
  isLoading: false,
  error: null,

  async hydrate() {
    if (get().isHydrated) return;

    set({ isLoading: true, error: null });
    const [accessToken, refreshToken, storedUser] = await Promise.all([
      readAccessToken(),
      readRefreshToken(),
      readStoredUser(),
    ]);

    if (accessToken) {
      try {
        const response = await api.get<{ user: MobileSessionUser }>("/api/mobile/v1/auth/me", { accessToken });
        await writeStoredUser(response.user);
        set({ user: response.user, accessToken, refreshToken, isHydrated: true, isLoading: false });
        return;
      } catch {
        // Access tokens are intentionally short lived. A refresh token gets the next chance.
      }
    }

    if (refreshToken) {
      try {
        const refreshed = await api.mobileRefresh({ refreshToken, deviceId: await getDeviceId() });
        await storeSession(refreshed);
        set({
          user: refreshed.user,
          accessToken: refreshed.accessToken,
          refreshToken: refreshed.refreshToken,
          isHydrated: true,
          isLoading: false,
        });
        return;
      } catch (error) {
        if (isRejectedSession(error)) {
          await clearTokens();
          set({ user: null, accessToken: null, refreshToken: null, isHydrated: true, isLoading: false });
          return;
        }
      }
    }

    if (storedUser && (accessToken || refreshToken)) {
      set({ user: storedUser, accessToken, refreshToken, isHydrated: true, isLoading: false });
      return;
    }

    await clearTokens();
    set({ user: null, accessToken: null, refreshToken: null, isHydrated: true, isLoading: false });
  },

  async login(email, password) {
    set({ isLoading: true, error: null });

    try {
      const response = await api.mobileLogin({
        email,
        password,
        app: "CUSTOMER_APP",
        deviceId: await getDeviceId(),
      });
      await storeSession(response);
      set({
        user: response.user,
        accessToken: response.accessToken,
        refreshToken: response.refreshToken,
        isHydrated: true,
        isLoading: false,
      });
    } catch (error) {
      set({ error: errorMessage(error), isLoading: false });
      throw error;
    }
  },

  async register(input) {
    set({ isLoading: true, error: null });
    try {
      const response = await api.mobileRegister({ ...input, deviceId: await getDeviceId() });
      await storeSession(response);
      set({
        user: response.user,
        accessToken: response.accessToken,
        refreshToken: response.refreshToken,
        isHydrated: true,
        isLoading: false,
      });
    } catch (error) {
      set({ error: errorMessage(error), isLoading: false });
      throw error;
    }
  },

  async loginWithGoogle(idToken) {
    set({ isLoading: true, error: null });
    try {
      const response = await api.mobileGoogleSignIn({ idToken, deviceId: await getDeviceId() });
      await storeSession(response);
      set({
        user: response.user,
        accessToken: response.accessToken,
        refreshToken: response.refreshToken,
        isHydrated: true,
        isLoading: false,
      });
    } catch (error) {
      set({ error: errorMessage(error), isLoading: false });
      throw error;
    }
  },

  async loginWithGoogleCode(code) {
    if (completedGoogleCodes.has(code)) return;
    const inFlight = googleCodeExchanges.get(code);
    if (inFlight) return inFlight;

    const exchange = (async () => {
      set({ isLoading: true, error: null });
      try {
        const response = await api.mobileGoogleExchange({ code, deviceId: await getDeviceId() });
        await storeSession(response);
        set({
          user: response.user,
          accessToken: response.accessToken,
          refreshToken: response.refreshToken,
          isHydrated: true,
          isLoading: false,
        });
        completedGoogleCodes.add(code);
        if (completedGoogleCodes.size > 8) {
          const oldest = completedGoogleCodes.values().next().value;
          if (oldest) completedGoogleCodes.delete(oldest);
        }
      } catch (error) {
        set({ error: errorMessage(error), isLoading: false });
        throw error;
      }
    })();
    googleCodeExchanges.set(code, exchange);
    try {
      await exchange;
    } finally {
      if (googleCodeExchanges.get(code) === exchange) googleCodeExchanges.delete(code);
    }
  },

  async logout() {
    const { accessToken, refreshToken } = get();
    set({ isLoading: true });

    try {
      await api.post("/api/mobile/v1/auth/logout", { refreshToken }, { accessToken });
    } catch {
      // Logout must clear local credentials even if the network is unavailable.
    }

    await clearTokens();
    set({ user: null, accessToken: null, refreshToken: null, isHydrated: true, isLoading: false, error: null });
  },
}));
