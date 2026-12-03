import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";

const pendingStateKey = "fitbazar.customer.googleOAuthState";
let checkedState: string | null = null;
let stateCheck: Promise<boolean> | null = null;

export function createGoogleOAuthState() {
  return Crypto.randomUUID();
}

export async function savePendingGoogleOAuthState(state: string) {
  checkedState = null;
  stateCheck = null;
  await SecureStore.setItemAsync(pendingStateKey, state);
}

export function verifyPendingGoogleOAuthState(state: string | undefined) {
  if (!state) return Promise.resolve(false);
  if (checkedState === state && stateCheck) return stateCheck;

  checkedState = state;
  stateCheck = (async () => {
    const stored = await SecureStore.getItemAsync(pendingStateKey).catch(() => null);
    if (stored !== state) return false;
    await SecureStore.deleteItemAsync(pendingStateKey).catch(() => undefined);
    return true;
  })();
  return stateCheck;
}

export async function clearPendingGoogleOAuthState(state: string) {
  const stored = await SecureStore.getItemAsync(pendingStateKey).catch(() => null);
  if (stored === state) await SecureStore.deleteItemAsync(pendingStateKey).catch(() => undefined);
  if (checkedState === state) {
    checkedState = null;
    stateCheck = null;
  }
}
