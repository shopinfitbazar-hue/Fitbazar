import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, InteractionManager, Linking, Modal, Pressable, Share, StyleSheet, Text, TextInput, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { Image } from "expo-image";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CartItemDto, PublicProductSummary } from "@fitbazar/shared-types";
import { API_BASE_URL, api } from "@/api/client";
import { useFeedback } from "@/components/FeedbackToast";
import { ProductCard } from "@/components/ProductCard";
import { PrimaryButton } from "@/components/PrimaryButton";
import { Screen } from "@/components/Screen";
import { useAuthStore } from "@/state/auth";
import { useRecentlyViewed } from "@/state/recentlyViewed";
import { colors, radius, spacing } from "@/styles/theme";
import { money } from "@/utils/format";
import { IMAGE_PLACEHOLDER, optimizedImageUrl, prefetchImages } from "@/utils/image";
import { addOptimisticCartItem, type MobileCartData, upsertCartItem } from "@/utils/cart";
import { showRestockAlertSavedNotification } from "@/services/push";

type ProductDetailResponse = {
  product: PublicProductSummary & {
    reviews?: Array<{ id?: string; rating?: number; comment?: string | null; user?: { name?: string | null } }>;
  };
  similarProducts: PublicProductSummary[];
  alsoBoughtProducts: PublicProductSummary[];
};

export default function ProductDetailsScreen() {
  const params = useLocalSearchParams<{ slug?: string }>();
  const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug;
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const showFeedback = useFeedback();
  const addRecentlyViewed = useRecentlyViewed((state) => state.add);
  const galleryRef = useRef<FlatList<string>>(null);
  const zoomGalleryRef = useRef<FlatList<string>>(null);
  const { width: viewportWidth, height: viewportHeight } = useWindowDimensions();
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [selectedColor, setSelectedColor] = useState<string | undefined>();
  const [selectedSize, setSelectedSize] = useState<string | undefined>();
  const [isZoomed, setIsZoomed] = useState(false);
  const [restockSaved, setRestockSaved] = useState(false);
  const detail = useQuery({
    queryKey: ["product", slug],
    enabled: Boolean(slug),
    queryFn: () => api.get<ProductDetailResponse>(`/api/products/${encodeURIComponent(slug || "")}`),
    staleTime: 30_000,
  });

  const product = detail.data?.product;
  const tiktokHandle = product?.vendor?.tiktok?.trim().replace(/^@/, "") || "";
  const tiktokUrl = product?.tiktokUrl || (/^[a-zA-Z0-9._]{2,24}$/.test(tiktokHandle) ? `https://www.tiktok.com/@${tiktokHandle}` : null);
  const galleryImages = product?.images?.filter(Boolean) ?? [];
  const image = galleryImages[activeImageIndex] || galleryImages[0];
  const isOutOfStock = product?.stock !== undefined && product.stock <= 0;
  const rating = useMemo(() => {
    const reviews = product?.reviews ?? [];
    if (!reviews.length) return null;
    const total = reviews.reduce((sum, review) => sum + Number(review.rating || 0), 0);
    return (total / reviews.length).toFixed(1);
  }, [product]);

  useEffect(() => {
    if (!product) return undefined;

    const task = InteractionManager.runAfterInteractions(() => {
      void addRecentlyViewed(product);
      void prefetchImages(product.images.slice(1, 4), 900);
    });

    setSelectedColor(product.colors?.[0]);
    setSelectedSize(product.sizes?.[0]);
    setActiveImageIndex(0);
    setRestockSaved(false);
    return () => task.cancel();
  }, [product, addRecentlyViewed]);

  const addToCart = useMutation({
    mutationFn: async (destination: "cart" | "checkout") => {
      if (!product) throw new Error("Product is unavailable.");
      const response = await api.addMobileCartItem({ productId: product.id, quantity: 1, size: selectedSize, color: selectedColor });
      return { response, destination };
    },
    onMutate: async () => {
      if (!product) return undefined;
      await queryClient.cancelQueries({ queryKey: ["mobile-cart"] });
      const previous = queryClient.getQueryData<MobileCartData>(["mobile-cart"]);
      const optimisticItem: CartItemDto = {
        id: `optimistic-${product.id}-${selectedSize || "default"}-${selectedColor || "default"}`,
        productId: product.id,
        slug: product.slug,
        name: product.name,
        price: product.price,
        originalPrice: product.compareAtPrice ?? undefined,
        image: product.images[0] || "",
        vendorId: product.vendor?.id || "",
        vendorName: product.vendor?.shopName || "FitBazar",
        vendorSlug: product.vendor?.slug,
        quantity: 1,
        size: selectedSize,
        color: selectedColor,
      };
      queryClient.setQueryData<MobileCartData>(["mobile-cart"], (current) => addOptimisticCartItem(current, optimisticItem));
      return { previous };
    },
    onSuccess: (result) => {
      queryClient.setQueryData<MobileCartData>(["mobile-cart"], (current) => upsertCartItem(current, result.response.item));
      showFeedback("Added to your cart.", "success");
      router.push(result.destination === "checkout" ? "/checkout" : "/cart");
    },
    onError: (error, _destination, context) => {
      queryClient.setQueryData(["mobile-cart"], context?.previous);
      showFeedback(error instanceof Error ? error.message : "Could not add this item.", "error");
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ["mobile-cart"] }),
  });

  const addToWishlist = useMutation({
    mutationFn: async () => {
      if (!product) return null;
      if (!user) {
        router.push("/login");
        return null;
      }
      return api.addMobileWishlistItem({ productId: product.id });
    },
    onSuccess: async (response) => {
      if (!response) return;
      await queryClient.invalidateQueries({ queryKey: ["mobile-wishlist"] });
      showFeedback("Saved to your wishlist.", "success");
    },
    onError: (error) => {
      showFeedback(error instanceof Error ? error.message : "Could not save this item.", "error");
    },
  });

  const submitReview = useMutation({
    mutationFn: () => api.createMobileReview({ productId: product?.id || "", rating: reviewRating, comment: reviewComment }),
    onSuccess: async () => {
      setReviewComment("");
      await queryClient.invalidateQueries({ queryKey: ["product", slug] });
      showFeedback("Thank you. Your review was submitted.", "success");
    },
    onError: (error) => showFeedback(error instanceof Error ? error.message : "Could not submit your review.", "error"),
  });

  const notifyRestock = useMutation({
    mutationFn: async () => {
      if (!product) throw new Error("Product is unavailable.");
      if (!user) {
        router.push("/login");
        return null;
      }
      return api.createMobileRestockAlert({ productId: product.id });
    },
    onSuccess: async (response) => {
      if (!response || !product) return;
      setRestockSaved(true);
      await queryClient.invalidateQueries({ queryKey: ["mobile-wishlist"] });
      showFeedback("We'll notify you when this item is back.", "success");
      void showRestockAlertSavedNotification(product.name).catch(() => undefined);
    },
    onError: (error) => showFeedback(error instanceof Error ? error.message : "Could not save this restock alert.", "error"),
  });

  function startCartAction(destination: "cart" | "checkout") {
    if (!user) {
      router.push("/login");
      return;
    }
    addToCart.mutate(destination);
  }

  async function shareProduct() {
    if (!product) return;
    await Share.share({
      title: product.name,
      message: `${product.name}\n${API_PRODUCT_URL(product.slug)}`,
      url: API_PRODUCT_URL(product.slug),
    });
  }

  function scrollToImage(index: number) {
    if (!galleryImages[index]) return;
    setActiveImageIndex(index);
    galleryRef.current?.scrollToIndex({ index, animated: true });
  }

  function handleGalleryScrollEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const width = viewportWidth || 1;
    const index = Math.round(event.nativeEvent.contentOffset.x / width);
    if (galleryImages[index]) setActiveImageIndex(index);
  }

  if (detail.isLoading) {
    return (
      <Screen>
        <ActivityIndicator color={colors.gold} />
      </Screen>
    );
  }

  if (!product) {
    return (
      <Screen>
        <Text style={styles.title}>Product not found</Text>
      </Screen>
    );
  }

  return (
    <Screen contentStyle={styles.screen}>
      <View style={styles.gallery}>
        <View style={styles.galleryFrame}>
          {galleryImages.length ? (
            <FlatList
              ref={galleryRef}
              data={galleryImages}
              horizontal
              pagingEnabled
              keyExtractor={(item, index) => `${item}-${index}`}
              showsHorizontalScrollIndicator={false}
              initialNumToRender={2}
              maxToRenderPerBatch={2}
              windowSize={3}
              getItemLayout={(_, index) => ({ length: viewportWidth, offset: viewportWidth * index, index })}
              onMomentumScrollEnd={handleGalleryScrollEnd}
              onScrollToIndexFailed={(info) => {
                setTimeout(() => galleryRef.current?.scrollToIndex({ index: info.index, animated: false }), 80);
              }}
              renderItem={({ item, index }) => (
                <Pressable accessibilityLabel={`Zoom product image ${index + 1} of ${galleryImages.length}`} accessibilityRole="button" onPress={() => setIsZoomed(true)} style={[styles.imageSlide, { width: viewportWidth }]}>
                  <Image alt={`${product.name} image ${index + 1}`} cachePolicy="memory-disk" contentFit="contain" placeholder={{ blurhash: IMAGE_PLACEHOLDER }} source={optimizedImageUrl(item, 1400, 90)} style={styles.image} transition={120} />
                </Pressable>
              )}
            />
          ) : (
            <View style={[styles.imageSlide, { width: viewportWidth }]}><View style={[styles.image, styles.placeholder]} /></View>
          )}
          {isOutOfStock ? <View style={styles.galleryStockBadge}><Text style={styles.galleryStockText}>OUT OF STOCK</Text></View> : null}
          <Pressable accessibilityLabel="Share product" accessibilityRole="button" onPress={() => void shareProduct()} style={styles.shareAction}><Ionicons name="share-social-outline" size={21} color={colors.ink} /></Pressable>
          <Pressable accessibilityLabel="Save to wishlist" accessibilityRole="button" onPress={() => addToWishlist.mutate()} style={styles.galleryAction}><Ionicons name="heart-outline" size={21} color={colors.ink} /></Pressable>
          {galleryImages.length > 1 ? <View style={styles.galleryCounter}><Text style={styles.galleryCounterText}>{activeImageIndex + 1} / {galleryImages.length}</Text></View> : null}
          {galleryImages.length > 1 ? <View style={styles.galleryDots}>{galleryImages.slice(0, 6).map((_, index) => <Pressable key={index} accessibilityLabel={`Show image ${index + 1}`} onPress={() => scrollToImage(index)} style={[styles.galleryDot, index === activeImageIndex && styles.galleryDotActive]} />)}</View> : null}
        </View>
        {galleryImages.length > 1 ? (
          <FlatList
            horizontal
            data={galleryImages}
            keyExtractor={(item, index) => `thumb-${item}-${index}`}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.thumbnailList}
            renderItem={({ item, index }) => (
              <Pressable accessibilityLabel={`Open product image ${index + 1}`} accessibilityRole="button" onPress={() => scrollToImage(index)} style={[styles.thumbnailButton, index === activeImageIndex && styles.thumbnailButtonActive]}>
                <Image alt={`${product.name} thumbnail ${index + 1}`} cachePolicy="memory-disk" contentFit="cover" source={optimizedImageUrl(item, 220, 84)} style={styles.thumbnailImage} />
              </Pressable>
            )}
          />
        ) : null}
      </View>

      <View style={styles.content}>
        <Text style={styles.vendor}>{product.vendor?.shopName || "FitBazar"}</Text>
        {product.vendor?.whatsapp || tiktokUrl ? <View style={styles.vendorLinks}>
          {product.vendor?.whatsapp ? <Pressable accessibilityRole="link" accessibilityLabel={`Ask the shop about ${product.name} on WhatsApp`} onPress={() => void Linking.openURL(`https://wa.me/${product.vendor?.whatsapp?.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(`Hello, is ${product.name} available? ${API_PRODUCT_URL(product.slug)}`)}`).catch(() => showFeedback("Could not open WhatsApp.", "error"))} style={styles.vendorLink}><Ionicons name="logo-whatsapp" size={16} color={colors.success}/><Text style={styles.vendorLinkText}>WhatsApp shop</Text></Pressable> : null}
          {tiktokUrl ? <Pressable accessibilityRole="link" accessibilityLabel="Open TikTok" onPress={() => void Linking.openURL(tiktokUrl).catch(() => showFeedback("Could not open TikTok.", "error"))} style={styles.vendorLink}><Ionicons name="logo-tiktok" size={16} color={colors.ink}/><Text style={styles.vendorLinkText}>TikTok</Text></Pressable> : null}
        </View> : null}
        <Text style={styles.title}>{product.name}</Text>
        <View style={styles.metaRow}>
          <Text style={styles.price}>{money(product.price)}</Text>
          {product.compareAtPrice && product.compareAtPrice > product.price ? <Text style={styles.compare}>{money(product.compareAtPrice)}</Text> : null}
          {rating ? <Text style={styles.rating}>{rating} stars</Text> : null}
        </View>
        <Text style={[styles.stock, isOutOfStock && styles.outOfStock]}>{isOutOfStock ? "Out of stock" : product.stock && product.stock <= 5 ? `Only ${product.stock} left` : "In stock"}</Text>

        {product.description ? <Text style={styles.description}>{product.description}</Text> : null}

        {product.colors?.length ? (
          <View style={styles.optionBlock}>
            <Text style={styles.optionTitle}>Colors</Text>
            <View style={styles.optionRow}>
              {product.colors.map((color) => (
                <Pressable key={color} accessibilityRole="button" accessibilityState={{selected:selectedColor === color}} onPress={() => setSelectedColor(color)} style={[styles.optionPill, selectedColor === color && styles.optionPillActive]}><Text style={[styles.optionText, selectedColor === color && styles.optionTextActive]}>{color}</Text></Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {product.sizes?.length ? (
          <View style={styles.optionBlock}>
            <Text style={styles.optionTitle}>Sizes</Text>
            <View style={styles.optionRow}>
              {product.sizes.map((size) => (
                <Pressable key={size} accessibilityRole="button" accessibilityState={{selected:selectedSize === size}} onPress={() => setSelectedSize(size)} style={[styles.optionPill, selectedSize === size && styles.optionPillActive]}><Text style={[styles.optionText, selectedSize === size && styles.optionTextActive]}>{size}</Text></Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {isOutOfStock ? (
          <Pressable accessibilityRole="button" disabled={notifyRestock.isPending || restockSaved} onPress={() => notifyRestock.mutate()} style={[styles.notifyButton, restockSaved && styles.notifyButtonSaved]}>
            <Ionicons name={restockSaved ? "checkmark-circle" : "notifications-outline"} size={19} color={restockSaved ? colors.success : colors.surface} />
            <Text style={[styles.notifyText, restockSaved && styles.notifyTextSaved]}>{notifyRestock.isPending ? "Saving..." : restockSaved ? "Alert Saved" : "Notify Me When Available"}</Text>
          </Pressable>
        ) : (
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" disabled={addToCart.isPending} style={styles.addButton} onPress={() => startCartAction("cart")}><Ionicons name="bag-add-outline" size={19} color={colors.surface} /><Text style={styles.addButtonText}>{addToCart.isPending ? "Adding..." : "Add to Cart"}</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={addToCart.isPending} style={styles.buyNow} onPress={() => startCartAction("checkout")}>
              <Text style={styles.buyNowText}>{addToCart.isPending ? "Please wait..." : "Buy Now"}</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.reviewBlock}>
          <Text style={styles.optionTitle}>Customer Reviews</Text>
          {product.reviews?.slice(0, 4).map((review, index) => (
            <View key={review.id || String(index)} style={styles.reviewCard}>
              <Text style={styles.reviewRating}>{"★".repeat(Number(review.rating || 0))}</Text>
              {review.comment ? <Text style={styles.reviewComment}>{review.comment}</Text> : null}
              <Text style={styles.reviewAuthor}>{review.user?.name || "Verified customer"}</Text>
            </View>
          ))}
          {user ? <View style={styles.reviewForm}>
            <View style={styles.ratingRow}>{[1,2,3,4,5].map((value) => <Pressable key={value} onPress={() => setReviewRating(value)}><Text style={[styles.ratingStar, value <= reviewRating && styles.ratingStarActive]}>★</Text></Pressable>)}</View>
            <TextInput value={reviewComment} onChangeText={setReviewComment} placeholder="Share your experience after delivery" placeholderTextColor={colors.inkMuted} multiline style={styles.reviewInput}/>
            <PrimaryButton loading={submitReview.isPending} onPress={() => submitReview.mutate()}>Submit Review</PrimaryButton>
          </View> : null}
        </View>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>You may also like</Text>
      </View>
      <FlatList
        horizontal
        data={detail.data?.similarProducts ?? []}
        keyExtractor={(item) => item.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.relatedList}
        renderItem={({ item }) => <ProductCard product={item} />}
      />
      <Modal animationType="fade" onRequestClose={() => setIsZoomed(false)} transparent visible={isZoomed}>
        <View style={styles.zoomBackdrop}>
          <Pressable accessibilityLabel="Close image zoom" accessibilityRole="button" onPress={() => setIsZoomed(false)} style={styles.zoomClose}><Ionicons name="close" size={28} color={colors.surface} /></Pressable>
          {galleryImages.length ? (
            <>
              <FlatList
                ref={zoomGalleryRef}
                data={galleryImages}
                horizontal
                pagingEnabled
                key={`zoom-${activeImageIndex}`}
                keyExtractor={(item, index) => `zoom-${item}-${index}`}
                showsHorizontalScrollIndicator={false}
                initialScrollIndex={activeImageIndex}
                getItemLayout={(_, index) => ({ length: viewportWidth, offset: viewportWidth * index, index })}
                onMomentumScrollEnd={handleGalleryScrollEnd}
                onScrollToIndexFailed={(info) => {
                  setTimeout(() => zoomGalleryRef.current?.scrollToIndex({ index: info.index, animated: false }), 80);
                }}
                renderItem={({ item }) => (
                  <View style={[styles.zoomSlide, { width: viewportWidth }]}>
                    <Image alt={product.name} cachePolicy="memory-disk" contentFit="contain" source={optimizedImageUrl(item, 1800, 92)} style={[styles.zoomImage, { height: viewportHeight * 0.82 }]} />
                  </View>
                )}
              />
              {galleryImages.length > 1 ? <View style={styles.zoomCounter}><Text style={styles.zoomCounterText}>{activeImageIndex + 1} / {galleryImages.length}</Text></View> : null}
            </>
          ) : image ? <Image alt={product.name} cachePolicy="memory-disk" contentFit="contain" source={optimizedImageUrl(image, 1800, 92)} style={styles.zoomImage} /> : null}
        </View>
      </Modal>
    </Screen>
  );
}

function API_PRODUCT_URL(slug: string) {
  return `${API_BASE_URL}/products/${encodeURIComponent(slug)}`;
}

const styles = StyleSheet.create({
  screen: {
    paddingHorizontal: 0,
  },
  image: {
    width: "100%",
    aspectRatio: 0.84,
    backgroundColor: colors.mist,
  },
  imageSlide: { alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  gallery: { backgroundColor: colors.surface },
  galleryFrame: { position: "relative", overflow: "hidden", backgroundColor: colors.surface },
  galleryStockBadge: { position: "absolute", left: spacing.lg, bottom: spacing.lg, minHeight: 34, justifyContent: "center", borderRadius: radius.sm, backgroundColor: "rgba(16,24,39,0.92)", paddingHorizontal: spacing.md },
  galleryStockText: { color: colors.surface, fontSize: 12, fontWeight: "900" },
  galleryAction: { position: "absolute", top: spacing.md, right: spacing.md, width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 20, backgroundColor: "rgba(255,255,255,0.94)" },
  shareAction: { position: "absolute", top: spacing.md, left: spacing.md, width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 20, backgroundColor: "rgba(255,255,255,0.94)" },
  galleryCounter: { position: "absolute", right: spacing.md, bottom: spacing.lg, minHeight: 28, justifyContent: "center", borderRadius: 999, backgroundColor: "rgba(16,24,39,0.74)", paddingHorizontal: spacing.sm },
  galleryCounterText: { color: colors.surface, fontSize: 11, fontWeight: "900" },
  galleryDots: { position: "absolute", left: 0, right: 0, bottom: spacing.md, flexDirection: "row", justifyContent: "center", gap: 6 },
  galleryDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.line },
  galleryDotActive: { width: 18, backgroundColor: colors.ink },
  thumbnailList: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  thumbnailButton: { width: 58, height: 68, overflow: "hidden", borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.mist },
  thumbnailButtonActive: { borderColor: colors.goldDark, borderWidth: 2 },
  thumbnailImage: { width: "100%", height: "100%" },
  placeholder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  content: {
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  vendor: {
    color: colors.goldDark,
    fontSize: 13,
    fontWeight: "900",
    textTransform: "uppercase",
  },
  vendorLinks: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  vendorLink: { minHeight: 36, flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, paddingHorizontal: 10 },
  vendorLinkText: { color: colors.ink, fontSize: 11, fontWeight: "800" },
  title: {
    color: colors.ink,
    fontSize: 26,
    fontWeight: "900",
    lineHeight: 32,
  },
  metaRow: {
    minHeight: 28,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.sm,
  },
  price: {
    color: colors.goldDark,
    fontSize: 22,
    fontWeight: "900",
  },
  compare: {
    color: colors.inkMuted,
    fontSize: 14,
    textDecorationLine: "line-through",
  },
  rating: {
    color: colors.success,
    fontWeight: "800",
  },
  stock: { color: colors.success, fontSize: 13, fontWeight: "900" },
  outOfStock: { color: colors.danger },
  description: {
    color: colors.inkMuted,
    fontSize: 15,
    lineHeight: 23,
  },
  reviewBlock: { gap: spacing.sm },
  reviewCard: { gap: spacing.xs, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface, padding: spacing.md },
  reviewRating: { color: colors.goldDark, fontWeight: "900" },
  reviewComment: { color: colors.ink, lineHeight: 20 },
  reviewAuthor: { color: colors.inkMuted, fontSize: 12 },
  reviewForm: { gap: spacing.sm, marginTop: spacing.sm },
  ratingRow: { flexDirection: "row", gap: spacing.sm },
  ratingStar: { color: colors.line, fontSize: 30 },
  ratingStarActive: { color: colors.gold },
  reviewInput: { minHeight: 90, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, color: colors.ink, padding: spacing.md, textAlignVertical: "top" },
  optionBlock: {
    gap: spacing.sm,
  },
  optionTitle: {
    color: colors.ink,
    fontWeight: "900",
  },
  optionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  optionPill: {
    minHeight: 34,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
  },
  optionText: {
    color: colors.ink,
    fontWeight: "800",
  },
  optionPillActive: { borderColor: colors.ink, backgroundColor: colors.ink },
  optionTextActive: { color: colors.surface },
  actions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  addButton: { flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, borderRadius: radius.sm, backgroundColor: colors.ink },
  addButtonText: { color: colors.surface, fontWeight: "900" },
  notifyButton: { minHeight: 50, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, borderRadius: radius.sm, backgroundColor: colors.ink },
  notifyButtonSaved: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  notifyText: { color: colors.surface, fontWeight: "900" },
  notifyTextSaved: { color: colors.success },
  buyNow: {
    flex: 1,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    backgroundColor: colors.gold,
  },
  buyNowText: {
    color: colors.surface,
    fontWeight: "900",
  },
  disabledButton: { opacity: 0.5 },
  zoomBackdrop: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(7,13,24,0.96)" },
  zoomClose: { position: "absolute", top: 52, right: spacing.lg, zIndex: 2, width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  zoomSlide: { flex: 1, alignItems: "center", justifyContent: "center" },
  zoomImage: { width: "100%", height: "82%" },
  zoomCounter: { position: "absolute", bottom: 46, alignSelf: "center", minHeight: 32, justifyContent: "center", borderRadius: 999, backgroundColor: "rgba(255,255,255,0.12)", paddingHorizontal: spacing.md },
  zoomCounterText: { color: colors.surface, fontSize: 13, fontWeight: "900" },
  sectionHeader: {
    paddingHorizontal: spacing.lg,
  },
  sectionTitle: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: "900",
  },
  relatedList: {
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
});
