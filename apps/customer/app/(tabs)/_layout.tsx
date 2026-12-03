import type { ComponentProps } from "react";
import type { ColorValue } from "react-native";
import { Tabs, router } from "expo-router";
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
  const cart = useQuery({
    queryKey: ["mobile-cart"],
    queryFn: () => api.mobileCart(),
    enabled: Boolean(user),
    staleTime: 0,
  });
  const count = cartItemCount(cart.data);

  return (
    <Tabs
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
      <Tabs.Screen name="index" options={{ title: "Home", tabBarIcon: tabIcon("home-outline") }} />
      <Tabs.Screen
        name="search"
        listeners={{
          tabPress: (event) => {
            event.preventDefault();
            router.replace("/search");
          },
        }}
        options={{ title: "Categories", tabBarIcon: tabIcon("grid-outline") }}
      />
      <Tabs.Screen name="wishlist" options={{ title: "Wishlist", tabBarIcon: tabIcon("heart-outline") }} />
      <Tabs.Screen
        name="cart"
        options={{
          title: "Cart",
          tabBarIcon: tabIcon("bag-outline"),
          tabBarBadge: count > 0 ? count : undefined,
          tabBarBadgeStyle: { minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.goldDark, color: colors.surface, fontSize: 10, fontWeight: "900" },
        }}
      />
      <Tabs.Screen name="profile" options={{ title: "Account", tabBarIcon: tabIcon("person-outline") }} />
    </Tabs>
  );
}
