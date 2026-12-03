import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CartItemDto, WishlistItemDto } from "@fitbazar/shared-types";
import { api } from "@/api/client";
import { EmptyState } from "@/components/EmptyState";
import { useFeedback } from "@/components/FeedbackToast";
import { PrimaryButton } from "@/components/PrimaryButton";
import { Screen } from "@/components/Screen";
import { useAuthStore } from "@/state/auth";
import { colors, radius, spacing } from "@/styles/theme";
import { money } from "@/utils/format";
import { IMAGE_PLACEHOLDER, optimizedImageUrl } from "@/utils/image";
import { addOptimisticCartItem, type MobileCartData, upsertCartItem } from "@/utils/cart";

type WishlistData = { wishlist: WishlistItemDto[] };

export default function WishlistScreen() {
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const showFeedback = useFeedback();
  const wishlist = useQuery({
    queryKey: ["mobile-wishlist"],
    queryFn: () => api.mobileWishlist(),
    enabled: Boolean(user),
  });
  const removeItem = useMutation({
    mutationFn: (id: string) => api.removeMobileWishlistItem(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ["mobile-wishlist"] });
      const previous = queryClient.getQueryData<WishlistData>(["mobile-wishlist"]);
      queryClient.setQueryData<WishlistData>(["mobile-wishlist"], (current) => ({
        wishlist: (current?.wishlist ?? []).filter((item) => item.id !== id),
      }));
      return { previous };
    },
    onError: (error, _id, context) => {
      queryClient.setQueryData(["mobile-wishlist"], context?.previous);
      showFeedback(error instanceof Error ? error.message : "Could not remove this item.", "error");
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ["mobile-wishlist"] }),
  });
  const moveToCart = useMutation({
    mutationFn: async ({ item, size, color }: { item: WishlistItemDto; size?: string; color?: string }) => {
      const response = await api.addMobileCartItem({ productId: item.product.id, quantity: 1, size, color });
      await api.removeMobileWishlistItem(item.id);
      return response.item;
    },
    onMutate: async ({ item, size, color }) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: ["mobile-cart"] }),
        queryClient.cancelQueries({ queryKey: ["mobile-wishlist"] }),
      ]);
      const previousCart = queryClient.getQueryData<MobileCartData>(["mobile-cart"]);
      const previousWishlist = queryClient.getQueryData<WishlistData>(["mobile-wishlist"]);
      const optimisticItem: CartItemDto = {
        id: `optimistic-${item.product.id}-${size || "default"}-${color || "default"}`,
        productId: item.product.id,
        slug: item.product.slug,
        name: item.product.name,
        price: item.product.price,
        originalPrice: item.product.compareAtPrice ?? undefined,
        image: item.product.images[0] || "",
        vendorId: item.product.vendor?.id || "",
        vendorName: item.product.vendor?.shopName || "FitBazar",
        vendorSlug: item.product.vendor?.slug,
        quantity: 1,
        size,
        color,
      };
      queryClient.setQueryData<MobileCartData>(["mobile-cart"], (current) => addOptimisticCartItem(current, optimisticItem));
      queryClient.setQueryData<WishlistData>(["mobile-wishlist"], (current) => ({
        wishlist: (current?.wishlist ?? []).filter((entry) => entry.id !== item.id),
      }));
      return { previousCart, previousWishlist };
    },
    onSuccess: async (item) => {
      queryClient.setQueryData<MobileCartData>(["mobile-cart"], (current) => upsertCartItem(current, item));
      showFeedback("Moved to your cart.", "success");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["mobile-wishlist"] }),
        queryClient.invalidateQueries({ queryKey: ["mobile-cart"] }),
        queryClient.invalidateQueries({ queryKey: ["mobile-savings-nudge"] }),
      ]);
    },
    onError: (error, _variables, context) => {
      queryClient.setQueryData(["mobile-cart"], context?.previousCart);
      queryClient.setQueryData(["mobile-wishlist"], context?.previousWishlist);
      showFeedback(error instanceof Error ? error.message : "Could not move this item.", "error");
    },
  });

  if (!user) {
    return (
      <Screen>
        <EmptyState title="Login to view wishlist" message="Saved products are attached to your FitBazar account." />
        <PrimaryButton onPress={() => router.push("/login")}>Login</PrimaryButton>
      </Screen>
    );
  }

  const items = wishlist.data?.wishlist ?? [];

  return (
    <Screen contentStyle={styles.screen}>
      <Text style={styles.title}>Wishlist</Text>

      {items.length ? (
        <View style={styles.list}>
          {items.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              onPress={() => router.push(`/product/${item.product.slug}`)}
              style={styles.card}
            >
              {item.product.images[0] ? <Image alt={item.product.name} cachePolicy="memory-disk" contentFit="cover" placeholder={{ blurhash: IMAGE_PLACEHOLDER }} source={optimizedImageUrl(item.product.images[0], 240)} style={styles.image} transition={100} /> : <View style={styles.image} />}
              <View style={styles.body}>
                <Text numberOfLines={2} style={styles.name}>
                  {item.product.name}
                </Text>
                <Text style={styles.vendor}>{item.product.vendor?.shopName || "FitBazar"}</Text>
                <Text style={styles.price}>{money(item.product.price)}</Text>
                <View style={styles.actions}>
                  <Pressable accessibilityRole="button" disabled={moveToCart.isPending || item.product.stock === 0} onPress={(event) => { event.stopPropagation(); moveToCart.mutate({ item, size: item.product.sizes?.[0], color: item.product.colors?.[0] }); }} style={styles.move}>
                    <Text style={styles.moveText}>{item.product.stock === 0 ? "Out of stock" : "Move to cart"}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={(event) => { event.stopPropagation(); removeItem.mutate(item.id); }} style={styles.remove}>
                    <Text style={styles.removeText}>Remove</Text>
                  </Pressable>
                </View>
              </View>
            </Pressable>
          ))}
        </View>
      ) : (
        <EmptyState title={wishlist.isLoading ? "Loading wishlist" : "No saved products"} message="Save products from product detail pages." />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    paddingTop: spacing.sm,
  },
  title: {
    color: colors.ink,
    fontSize: 26,
    fontWeight: "900",
  },
  list: {
    gap: spacing.md,
  },
  card: {
    flexDirection: "row",
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: spacing.md,
  },
  image: {
    width: 88,
    height: 106,
    borderRadius: radius.sm,
    backgroundColor: colors.mist,
  },
  body: {
    flex: 1,
    gap: spacing.xs,
  },
  name: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "900",
    lineHeight: 21,
  },
  vendor: {
    color: colors.inkMuted,
    fontSize: 12,
  },
  price: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: "900",
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  move: { minHeight: 34, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, backgroundColor: colors.ink, paddingHorizontal: spacing.md },
  moveText: { color: colors.surface, fontSize: 12, fontWeight: "800" },
  remove: {
    minHeight: 34,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-start",
    borderRadius: radius.sm,
    backgroundColor: colors.mist,
    paddingHorizontal: spacing.md,
  },
  removeText: {
    color: colors.ink,
    fontWeight: "800",
  },
});
