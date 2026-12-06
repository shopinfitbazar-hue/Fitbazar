import type { ComponentProps } from "react";
import type { ColorValue } from "react-native";
import { useEffect } from "react";
import { Tabs, router, useSegments } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import { useAuthStore } from "@/state/auth";
import { colors } from "@/styles/theme";
import { cartItemCount } from "@/utils/cart";

type IconName = ComponentProps<typeof Ionicons>["name"];

function tabIcon(name: IconName) {
  function TabBarIcon({ color, size }: { color: ColorValue; size: number }) {
    return (
    <Ionicons name={name} size={size} color={String(color)} />
    );
  }
  TabBarIcon.displayName = `TabBarIcon(${name})`;
  return TabBarIcon;
}

export default function TabsLayout() {
  const user = useAuthStore((state) => state.user);
  const isVendor = user?.role === "VENDOR";
  const segments = useSegments() as string[];
  const activeTab = segments[segments.length - 1];
  const cart = useQuery({
    queryKey: ["mobile-cart"],
    queryFn: () => api.mobileCart(),
    enabled: user?.role === "CUSTOMER",
    staleTime: 0,
  });
  const count = cartItemCount(cart.data);

  useEffect(() => {
    if (isVendor && ["index", "search", "wishlist", "cart"].includes(activeTab || "")) {
      router.replace("/(tabs)/vendor");
    } else if (!isVendor && ["vendor", "vendor-orders", "vendor-products", "vendor-settings"].includes(activeTab || "")) {
      router.replace("/(tabs)");
    }
  }, [activeTab, isVendor]);

  return (
    <Tabs
      initialRouteName={isVendor ? "vendor" : "index"}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.gold,
        tabBarInactiveTintColor: colors.inkMuted,
        tabBarStyle: {
          borderTopColor: colors.line,
          backgroundColor: colors.surface,
          minHeight: 62,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "700",
        },
      }}
    >
      <Tabs.Screen name="vendor" options={{ title: "Overview", href: isVendor ? undefined : null, tabBarIcon: tabIcon("storefront-outline") }} />
      <Tabs.Screen name="vendor-orders" options={{ title: "Orders", href: isVendor ? undefined : null, tabBarIcon: tabIcon("receipt-outline") }} />
      <Tabs.Screen name="vendor-products" options={{ title: "Products", href: isVendor ? undefined : null, tabBarIcon: tabIcon("pricetag-outline") }} />
      <Tabs.Screen name="vendor-settings" options={{ title: "Shop", href: isVendor ? undefined : null, tabBarIcon: tabIcon("storefront-outline") }} />
      <Tabs.Screen name="index" options={{ title: "Home", href: isVendor ? null : undefined, tabBarIcon: tabIcon("home-outline") }} />
      <Tabs.Screen
        name="search"
        options={{ title: "Categories", href: isVendor ? null : undefined, tabBarIcon: tabIcon("grid-outline") }}
        listeners={{
          tabPress: (event) => {
            event.preventDefault();
            router.replace("/search");
          },
        }}
      />
      <Tabs.Screen name="wishlist" options={{ title: "Wishlist", href: isVendor ? null : undefined, tabBarIcon: tabIcon("heart-outline") }} />
      <Tabs.Screen
        name="cart"
        options={{
          title: "Cart",
          href: isVendor ? null : undefined,
          tabBarIcon: tabIcon("bag-outline"),
          tabBarBadge: count > 0 ? count : undefined,
          tabBarBadgeStyle: { minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.goldDark, color: colors.surface, fontSize: 10, fontWeight: "900" },
        }}
      />
      <Tabs.Screen name="profile" options={{ title: "Account", tabBarIcon: tabIcon("person-outline") }} />
    </Tabs>
  );
}
