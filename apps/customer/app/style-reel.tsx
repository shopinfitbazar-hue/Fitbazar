import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, SafeAreaView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PublicProductSummary } from "@fitbazar/shared-types";
import { api } from "@/api/client";
import { useFeedback } from "@/components/FeedbackToast";
import { useAuthStore } from "@/state/auth";
import { colors, spacing } from "@/styles/theme";
import { money } from "@/utils/format";
import { IMAGE_PLACEHOLDER, optimizedImageUrl, prefetchImages } from "@/utils/image";

export default function StyleReelScreen() {
  const { height, width } = useWindowDimensions();
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const showFeedback = useFeedback();
  const [savedProductIds, setSavedProductIds] = useState<Set<string>>(new Set());
  const products = useQuery({
    queryKey: ["products", "style-reel"],
    queryFn: () => api.products({ sort: "popular", inStock: true, limit: 30 }),
    staleTime: 5 * 60_000,
  });
  const wishlist = useQuery({
    queryKey: ["mobile-wishlist"],
    queryFn: () => api.mobileWishlist(),
    enabled: Boolean(user),
  });
  const saveProduct = useMutation({
    mutationFn: (productId: string) => api.addMobileWishlistItem({ productId }),
    onMutate: (productId) => {
      setSavedProductIds((current) => new Set(current).add(productId));
    },
    onSuccess: () => {
      showFeedback("Saved to your wishlist.", "success");
      void queryClient.invalidateQueries({ queryKey: ["mobile-wishlist"] });
    },
    onError: (error, productId) => {
      setSavedProductIds((current) => {
        const next = new Set(current);
        next.delete(productId);
        return next;
      });
      showFeedback(error instanceof Error ? error.message : "Could not save this product.", "error");
    },
  });
  const existingSavedIds = useMemo(
    () => new Set(wishlist.data?.wishlist.map((item) => item.product.id) ?? []),
    [wishlist.data?.wishlist],
  );
  const reelProducts = useMemo(
    () => products.data?.products.filter((product) => product.images[0]) ?? [],
    [products.data?.products],
  );
  const itemHeight = Math.max(520, height);
  const prefetchNextImage = useCallback(({ viewableItems }: { viewableItems: Array<{ index: number | null }> }) => {
    const nextImages = viewableItems
      .map((item) => reelProducts[(item.index ?? 0) + 1]?.images[0])
      .filter((value): value is string => Boolean(value));
    if (nextImages.length) void prefetchImages(nextImages, Math.round(width * 1.5));
  }, [reelProducts, width]);

  function save(product: PublicProductSummary) {
    if (!user) {
      router.push("/login");
      return;
    }
    if (existingSavedIds.has(product.id) || savedProductIds.has(product.id)) {
      router.push("/wishlist");
      return;
    }
    saveProduct.mutate(product.id);
  }

  if (products.isLoading) {
    return (
      <SafeAreaView style={styles.loading}>
        <ActivityIndicator color={colors.gold} size="large" />
        <Text style={styles.loadingText}>Curating your Style Reel...</Text>
      </SafeAreaView>
    );
  }

  if (!reelProducts.length) {
    return (
      <SafeAreaView style={styles.loading}>
        <Text style={styles.emptyTitle}>The next Style Reel is being curated.</Text>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.emptyButton}>
          <Text style={styles.emptyButtonText}>Back to Home</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <FlatList
        data={reelProducts}
        decelerationRate="fast"
        getItemLayout={(_data, index) => ({ index, length: itemHeight, offset: itemHeight * index })}
        initialNumToRender={2}
        keyExtractor={(product) => product.id}
        maxToRenderPerBatch={3}
        onViewableItemsChanged={prefetchNextImage}
        pagingEnabled
        removeClippedSubviews
        renderItem={({ item, index }) => {
          const isSaved = existingSavedIds.has(item.id) || savedProductIds.has(item.id);
          const discount = item.compareAtPrice && item.compareAtPrice > item.price
            ? Math.round(((item.compareAtPrice - item.price) / item.compareAtPrice) * 100)
            : item.discountPct;

          return (
            <View style={[styles.reelItem, { height: itemHeight }]}>
              <Image
                accessibilityLabel={item.name}
                alt={item.name}
                cachePolicy="memory-disk"
                contentFit="cover"
                placeholder={{ blurhash: IMAGE_PLACEHOLDER }}
                source={optimizedImageUrl(item.images[0], Math.round(width * 2), 88)}
                style={StyleSheet.absoluteFill}
                transition={100}
              />
              <View style={styles.topShade} />
              <View style={styles.bottomShade} />

              <View style={styles.header}>
                <Pressable accessibilityLabel="Close Style Reel" accessibilityRole="button" onPress={() => router.back()} style={styles.iconButton}>
                  <Ionicons name="close" color={colors.surface} size={24} />
                </Pressable>
                <View style={styles.reelBrand}>
                  <Ionicons name="sparkles" color={colors.gold} size={15} />
                  <Text style={styles.reelBrandText}>STYLE REEL</Text>
                </View>
                <View style={styles.positionPill}>
                  <Text style={styles.positionText}>{index + 1}/{reelProducts.length}</Text>
                </View>
              </View>

              <View style={styles.sideActions}>
                <Pressable accessibilityLabel={isSaved ? "Open wishlist" : "Save to wishlist"} accessibilityRole="button" onPress={() => save(item)} style={styles.roundAction}>
                  <Ionicons name={isSaved ? "heart" : "heart-outline"} color={isSaved ? "#FFCFD9" : colors.surface} size={27} />
                </Pressable>
                <Pressable accessibilityLabel="Open product details" accessibilityRole="button" onPress={() => router.push(`/product/${item.slug}`)} style={styles.roundAction}>
                  <Ionicons name="bag-handle-outline" color={colors.surface} size={25} />
                </Pressable>
              </View>

              <View style={styles.productCopy}>
                <View style={styles.metaRow}>
                  <Text numberOfLines={1} style={styles.vendor}>{item.vendor?.shopName || "FitBazar Curated"}</Text>
                  {discount ? <View style={styles.discountPill}><Text style={styles.discountText}>{discount}% OFF</Text></View> : null}
                </View>
                <Text numberOfLines={2} style={styles.productName}>{item.name}</Text>
                <View style={styles.priceRow}>
                  <Text style={styles.price}>{money(item.price)}</Text>
                  {item.compareAtPrice && item.compareAtPrice > item.price ? <Text style={styles.oldPrice}>{money(item.compareAtPrice)}</Text> : null}
                </View>
                <Pressable accessibilityRole="button" onPress={() => router.push(`/product/${item.slug}`)} style={styles.shopButton}>
                  <Text style={styles.shopButtonText}>See sizes and shop</Text>
                  <Ionicons name="arrow-forward" color={colors.ink} size={17} />
                </Pressable>
                <Text style={styles.swipeHint}>Swipe up for the next look</Text>
              </View>
            </View>
          );
        }}
        showsVerticalScrollIndicator={false}
        snapToAlignment="start"
        windowSize={3}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ink },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md, backgroundColor: colors.ink, padding: spacing.xl },
  loadingText: { color: colors.surface, fontSize: 15, fontWeight: "800" },
  emptyTitle: { color: colors.surface, fontSize: 22, fontWeight: "900", textAlign: "center" },
  emptyButton: { minHeight: 46, justifyContent: "center", borderRadius: 8, backgroundColor: colors.gold, paddingHorizontal: spacing.xl },
  emptyButtonText: { color: colors.ink, fontWeight: "900" },
  reelItem: { overflow: "hidden", justifyContent: "flex-end", backgroundColor: colors.ink },
  topShade: { position: "absolute", top: 0, right: 0, left: 0, height: 130, backgroundColor: "rgba(5,10,20,0.28)" },
  bottomShade: { position: "absolute", right: 0, bottom: 0, left: 0, height: 330, backgroundColor: "rgba(5,10,20,0.72)" },
  header: { position: "absolute", top: spacing.md, right: spacing.lg, left: spacing.lg, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  iconButton: { width: 42, height: 42, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.35)", borderRadius: 21, backgroundColor: "rgba(5,10,20,0.42)" },
  reelBrand: { minHeight: 34, flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: "rgba(185,135,69,0.55)", borderRadius: 17, backgroundColor: "rgba(5,10,20,0.64)", paddingHorizontal: 12 },
  reelBrandText: { color: colors.surface, fontSize: 12, fontWeight: "900" },
  positionPill: { minWidth: 42, height: 30, alignItems: "center", justifyContent: "center", borderRadius: 15, backgroundColor: "rgba(5,10,20,0.52)", paddingHorizontal: 8 },
  positionText: { color: colors.surface, fontSize: 11, fontWeight: "800" },
  sideActions: { position: "absolute", right: spacing.lg, bottom: 235, gap: spacing.md },
  roundAction: { width: 50, height: 50, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.4)", borderRadius: 25, backgroundColor: "rgba(5,10,20,0.54)" },
  productCopy: { gap: 8, paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  metaRow: { maxWidth: "78%", flexDirection: "row", alignItems: "center", gap: spacing.sm },
  vendor: { maxWidth: "70%", color: "#F3D7AE", fontSize: 12, fontWeight: "900", textTransform: "uppercase" },
  discountPill: { borderRadius: 4, backgroundColor: "#C62828", paddingHorizontal: 7, paddingVertical: 4 },
  discountText: { color: colors.surface, fontSize: 10, fontWeight: "900" },
  productName: { maxWidth: "86%", color: colors.surface, fontSize: 26, fontWeight: "900", lineHeight: 31 },
  priceRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  price: { color: colors.surface, fontSize: 20, fontWeight: "900" },
  oldPrice: { color: "rgba(255,255,255,0.66)", fontSize: 13, textDecorationLine: "line-through" },
  shopButton: { minHeight: 50, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, marginTop: spacing.xs, borderRadius: 8, backgroundColor: colors.gold },
  shopButtonText: { color: colors.ink, fontSize: 15, fontWeight: "900" },
  swipeHint: { color: "rgba(255,255,255,0.7)", fontSize: 11, fontWeight: "700", textAlign: "center" },
});
