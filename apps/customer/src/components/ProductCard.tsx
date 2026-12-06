import { Pressable, StyleSheet, Text, View } from "react-native";
import type { GestureResponderEvent } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { CartItemDto, PublicProductSummary } from "@fitbazar/shared-types";
import { api } from "@/api/client";
import { ProductSocialLinks } from "@/components/ProductSocialLinks";
import { useAuthStore } from "@/state/auth";
import { useFeedback } from "@/components/FeedbackToast";
import { addOptimisticCartItem, upsertCartItem, type MobileCartData } from "@/utils/cart";
import { money } from "@/utils/format";
import { colors, radius, spacing } from "@/styles/theme";
import { IMAGE_PLACEHOLDER, optimizedImageUrl } from "@/utils/image";

export function ProductCard({ product, compact = false, fill = false }: { product: PublicProductSummary; compact?: boolean; fill?: boolean }) {
  const image = product.images?.[0];
  const isOutOfStock = product.stock !== undefined && product.stock <= 0;
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const showFeedback = useFeedback();
  const wishlist = useQuery({ queryKey: ["mobile-wishlist"], queryFn: () => api.mobileWishlist(), enabled: Boolean(user) });
  const savedItem = wishlist.data?.wishlist.find((item) => item.product.id === product.id);
  const needsOptions = Boolean(product.sizes?.length || product.colors?.length);
  const addToBag = useMutation({
    mutationFn: async () => (await api.addMobileCartItem({ productId: product.id, quantity: 1 })).item,
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ["mobile-cart"] });
      const previous = queryClient.getQueryData<MobileCartData>(["mobile-cart"]);
      const optimistic: CartItemDto = {
        id: `optimistic-${product.id}-default-default`, productId: product.id, slug: product.slug,
        name: product.name, price: product.price, originalPrice: product.compareAtPrice ?? undefined,
        image: product.images[0] || "", vendorId: product.vendor?.id || "",
        vendorName: product.vendor?.shopName || "FitBazar", vendorSlug: product.vendor?.slug, quantity: 1,
      };
      queryClient.setQueryData<MobileCartData>(["mobile-cart"], (current) => addOptimisticCartItem(current, optimistic));
      return { previous };
    },
    onSuccess: (item) => {
      queryClient.setQueryData<MobileCartData>(["mobile-cart"], (current) => upsertCartItem(current, item));
      showFeedback("Added to your bag.", "success");
    },
    onError: (error, _input, context) => {
      queryClient.setQueryData(["mobile-cart"], context?.previous);
      showFeedback(error instanceof Error ? error.message : "Could not add this item.", "error");
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ["mobile-cart"] }),
  });
  const toggleSaved = useMutation({
    mutationFn: async () => savedItem ? api.removeMobileWishlistItem(savedItem.id) : api.addMobileWishlistItem({ productId: product.id }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["mobile-wishlist"] });
      showFeedback(savedItem ? "Removed from saved items." : "Saved for later.", "success");
    },
    onError: (error) => showFeedback(error instanceof Error ? error.message : "Could not update saved items.", "error"),
  });
  function openBag(event: GestureResponderEvent) {
    event.stopPropagation();
    if (!user) return router.push("/login");
    if (isOutOfStock) return;
    if (needsOptions) return router.push(`/product/${product.slug}`);
    addToBag.mutate();
  }
  function save(event: GestureResponderEvent) {
    event.stopPropagation();
    if (!user) return router.push("/login");
    toggleSaved.mutate();
  }

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(`/product/${product.slug}`)}
      style={({ pressed }) => [styles.card, compact && styles.compact, fill && styles.fill, pressed && styles.pressed]}
    >
      <View style={styles.media}>
        {image ? (
          <Image alt={product.name} cachePolicy="memory-disk" contentFit="cover" placeholder={{ blurhash: IMAGE_PLACEHOLDER }} source={optimizedImageUrl(image, 720, 84)} style={styles.image} transition={120} />
        ) : <View style={[styles.image, styles.placeholder]} />}
        {isOutOfStock ? <View style={styles.stockScrim} /> : null}
        {product.discountPct ? <View style={styles.saleBadge}><Text style={styles.saleText}>-{product.discountPct}%</Text></View> : null}
        {isOutOfStock ? <View style={styles.stockBadge}><Text style={styles.stockBadgeText}>OUT OF STOCK</Text></View> : null}
        <Pressable accessibilityRole="button" accessibilityLabel={savedItem ? "Remove from wishlist" : "Save to wishlist"} accessibilityState={{ selected: Boolean(savedItem) }} onPress={save} style={styles.heart}>
          <Ionicons name={savedItem ? "heart" : "heart-outline"} size={18} color={savedItem ? colors.danger : colors.ink} />
        </Pressable>
      </View>
      <View style={styles.body}>
        <Text numberOfLines={2} style={styles.name}>
          {product.name}
        </Text>
        <Text style={styles.vendor} numberOfLines={1}>
          {product.vendor?.shopName || "FitBazar"}
        </Text>
        <View style={styles.priceRow}>
          <Text style={styles.price}>{money(product.price)}</Text>
          {product.compareAtPrice && product.compareAtPrice > product.price ? <Text style={styles.compare}>{money(product.compareAtPrice)}</Text> : null}
        </View>
        <ProductSocialLinks name={product.name} whatsapp={product.vendor?.whatsapp} tiktok={product.vendor?.tiktok} productTikTok={product.tiktokUrl} compact />
        <Pressable accessibilityRole="button" disabled={isOutOfStock || addToBag.isPending} onPress={openBag} style={[styles.bagButton, isOutOfStock && styles.bagDisabled]}>
          <Ionicons name={needsOptions ? "options-outline" : "bag-add-outline"} size={16} color={colors.surface}/>
          <Text numberOfLines={1} style={styles.bagText}>{isOutOfStock ? "Unavailable" : addToBag.isPending ? "Adding…" : needsOptions ? "Choose options" : "Add to bag"}</Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 168,
    overflow: "visible",
    backgroundColor: "transparent",
  },
  compact: {
    width: "48%",
  },
  fill: {
    width: "100%",
  },
  pressed: {
    opacity: 0.9,
  },
  image: {
    width: "100%",
    aspectRatio: 0.8,
    backgroundColor: colors.mist,
  },
  media: { position: "relative", overflow: "hidden", borderRadius: radius.sm },
  stockScrim: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(16,24,39,0.26)" },
  placeholder: {
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    paddingHorizontal: 2,
  },
  name: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: "800",
    lineHeight: 18,
  },
  vendor: {
    color: colors.inkMuted,
    fontSize: 12,
  },
  priceRow: {
    minHeight: 22,
    flexWrap: "wrap",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  price: {
    color: colors.goldDark,
    fontSize: 15,
    fontWeight: "900",
  },
  compare: { color: colors.inkMuted, fontSize: 11, textDecorationLine: "line-through" },
  saleBadge: { position: "absolute", top: spacing.sm, left: spacing.sm, borderRadius: 4, backgroundColor: colors.danger, paddingHorizontal: 6, paddingVertical: 3 },
  saleText: { color: colors.surface, fontSize: 10, fontWeight: "900" },
  stockBadge: { position: "absolute", left: spacing.sm, right: spacing.sm, bottom: spacing.sm, minHeight: 28, alignItems: "center", justifyContent: "center", borderRadius: 6, backgroundColor: "rgba(16,24,39,0.92)" },
  stockBadgeText: { color: colors.surface, fontSize: 10, fontWeight: "900" },
  heart: { position: "absolute", top: spacing.sm, right: spacing.sm, width: 30, height: 30, alignItems: "center", justifyContent: "center", borderRadius: 15, backgroundColor: "rgba(255,255,255,0.92)" },
  bagButton: { minHeight: 38, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: radius.sm, backgroundColor: colors.ink, paddingHorizontal: spacing.sm },
  bagDisabled: { backgroundColor: colors.inkMuted },
  bagText: { color: colors.surface, fontSize: 11, fontWeight: "800" },
});
