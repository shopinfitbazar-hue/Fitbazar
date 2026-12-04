import { useEffect } from "react";
import { router } from "expo-router";
import { useAuthStore } from "@/state/auth";

export function useVendorGuard() {
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const role = useAuthStore((state) => state.user?.role);
  const isVendor = isHydrated && role === "VENDOR";

  useEffect(() => {
    if (isHydrated && role !== "VENDOR") router.replace("/(tabs)");
  }, [isHydrated, role]);

  return isVendor;
}
