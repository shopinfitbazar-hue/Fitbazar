import iconAsset from "../../assets/icon.png";
import { useEffect, useMemo, useState } from "react";
import { InteractionManager, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { PublicProductSummary } from "@fitbazar/shared-types";
import { api } from "@/api/client";
import { ProductCard } from "@/components/ProductCard";
import { Screen } from "@/components/Screen";
import { useRecentlyViewed } from "@/state/recentlyViewed";
import { useAuthStore } from "@/state/auth";
import { colors, radius, shadow, spacing } from "@/styles/theme";
import { cartItemCount } from "@/utils/cart";
import { IMAGE_PLACEHOLDER, optimizedImageUrl, prefetchImages } from "@/utils/image";

const fallbackCategories = ["Men", "Women", "Watches", "Shoes", "Bags", "Accessories"].map((name) => ({ id: name, name, image: null as string | null }));

function normalizeCategory(value: string) {
  return value.toLowerCase().replace(/[^a-z]/g, "");
}

function SectionHeader({ title, onViewAll }: { title: string; onViewAll?: () => void }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {onViewAll ? <Pressable accessibilityRole="button" onPress={onViewAll}><Text style={styles.link}>View all</Text></Pressable> : null}
    </View>
  );
}

function ProductGrid({ products }: { products: PublicProductSummary[] }) {
  return <View style={styles.productGrid}>{products.slice(0, 4).map((product) => <ProductCard key={product.id} product={product} compact />)}</View>;
}

export default function HomeScreen() {
  const recentlyViewed = useRecentlyViewed((state) => state.products);
  const user = useAuthStore((state) => state.user);
  const [activeBanner, setActiveBanner] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const storefront = useQuery({
    queryKey: ["mobile-storefront"],
    queryFn: () => api.mobileStorefront(),
    refetchInterval: 60_000,
    retry: false,
  });
  const featured = useQuery({ queryKey: ["products", "featured"], queryFn: () => api.products({ featured: true, limit: 10 }) });
  const popular = useQuery({ queryKey: ["products", "popular"], queryFn: () => api.products({ sort: "popular", limit: 10 }) });
  const flashSale = useQuery({ queryKey: ["products", "flash-sale"], queryFn: () => api.products({ minDiscount: 20, sort: "popular", limit: 8 }) });
  const brands = useQuery({ queryKey: ["vendors", "top"], queryFn: () => api.vendors({ limit: 8 }) });
  const categoryData = useQuery({ queryKey: ["categories"], queryFn: () => api.get<{ categories: Array<{ id: string; name: string; slug: string; image?: string | null }> }>("/api/categories") });
  const cart = useQuery({ queryKey: ["mobile-cart"], queryFn: () => api.mobileCart(), enabled: user?.role === "CUSTOMER", staleTime: 0 });
  const notifications = useQuery({
    queryKey: ["mobile-notifications"],
    queryFn: () => api.mobileNotifications(),
    enabled: user?.role === "CUSTOMER",
    refetchInterval: 60_000,
  });
  const recommendedCategory = recentlyViewed[0]?.category;
  const recommended = useQuery({
    queryKey: ["products", "recommended", recommendedCategory],
    queryFn: () => api.products({ category: recommendedCategory, sort: "popular", limit: 8 }),
    enabled: Boolean(recommendedCategory),
  });
  const cartCount = cartItemCount(cart.data);
  const unreadNotificationCount = notifications.data?.notifications.filter((item) => !item.isRead).length ?? 0;

  const featuredProducts = featured.data?.products ?? [];
  const popularProducts = popular.data?.products ?? [];
  const visualProducts = [...featuredProducts, ...popularProducts];
  const windows = [
    ...(storefront.data?.creators ?? []).flatMap(shop => shop.products[0]?.images[0] ? [{slug:shop.slug,name:shop.shopName,photo:shop.products[0].images[0]}] : []),
    ...visualProducts.flatMap(p => p.vendor?.slug && p.images[0] ? [{slug:p.vendor.slug,name:p.vendor.shopName,photo:p.images[0]}] : []),
  ].filter((shop,i,all) => all.findIndex(other => other.slug === shop.slug) === i).slice(0,8);
  const categoryItems = (categoryData.data?.categories.length ? categoryData.data.categories : fallbackCategories).slice(0, 8);
  const heroProduct = featuredProducts[0] || popularProducts[0];
  const banners = storefront.data?.banners ?? [];
  const banner = banners[activeBanner];
  const settings = storefront.data?.settings;
  const firstFeaturedImage = featuredProducts[0]?.images?.[0];
  const secondFeaturedImage = featuredProducts[1]?.images?.[0];
  const firstPopularImage = popularProducts[0]?.images?.[0];
  const heroImageUrl = banner?.imageUrl || heroProduct?.images?.[0] || "";
  const prefetchImageUrls = useMemo(
    () => [banner?.imageUrl, firstFeaturedImage, secondFeaturedImage, firstPopularImage].filter(Boolean) as string[],
    [banner?.imageUrl, firstFeaturedImage, secondFeaturedImage, firstPopularImage],
  );

  useEffect(() => {
    if (!prefetchImageUrls.length) return undefined;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const task = InteractionManager.runAfterInteractions(() => {
      timer = setTimeout(() => {
        void prefetchImages(prefetchImageUrls, 360);
      }, 700);
    });

    return () => {
      task.cancel();
      if (timer) clearTimeout(timer);
    };
  }, [prefetchImageUrls]);

  useEffect(() => {
    if (banners.length < 2) return;
    const timer = setInterval(() => setActiveBanner((current) => (current + 1) % banners.length), 5_000);
    return () => clearInterval(timer);
  }, [banners.length]);

  useEffect(() => {
    if (activeBanner >= banners.length) setActiveBanner(0);
  }, [activeBanner, banners.length]);

  useEffect(() => {
    if (user?.role === "VENDOR") router.replace("/(tabs)/vendor");
  }, [user?.role]);

  if (user?.role === "VENDOR") return <Screen><Text style={styles.muted}>Opening your vendor workspace...</Text></Screen>;

  function openHero() {
    const href = banner?.linkUrl || settings?.heroPrimaryHref;
    if (!href) {
      router.push(heroProduct ? `/product/${heroProduct.slug}` : "/search");
      return;
    }
    let path: string;
    try {
      const url = new URL(href, "https://www.fit-bazar.com");
      if (!["https:", "http:"].includes(url.protocol)) return;
      if (!["www.fit-bazar.com", "fit-bazar.com"].includes(url.hostname)) {
        void Linking.openURL(url.href).catch(() => undefined);
        return;
      }
      path = url.pathname;
    } catch { return; }
    const shop = path.match(/^\/shop\/([^/]+)\/?$/);
    if (shop) {
      router.push({ pathname: "/shop", params: { slug: shop[1] } });
      return;
    }
    const productMatch = path.match(/^\/products\/([^/?#]+)/);
    if (productMatch?.[1]) {
      router.push(`/product/${productMatch[1]}`);
      return;
    }
    router.push("/search");
  }

  async function refresh() {
    setIsRefreshing(true);
    await Promise.all([storefront.refetch(), featured.refetch(), popular.refetch(), flashSale.refetch(), brands.refetch(), categoryData.refetch(), recommended.refetch()]);
    setIsRefreshing(false);
  }

  return (
    <Screen contentStyle={styles.screen} onRefresh={() => void refresh()} refreshing={isRefreshing}>
      {settings?.announcementActive && settings.announcementBar ? (
        <View style={styles.announcement}><Text numberOfLines={2} style={styles.announcementText}>{settings.announcementBar}</Text></View>
      ) : null}
      <View style={styles.header}>
        <Pressable accessibilityLabel="Open account" accessibilityRole="button" onPress={() => router.push("/profile")} style={styles.iconButton}>
          <Ionicons name="menu-outline" size={23} color={colors.ink} />
        </Pressable>
        <View style={styles.brand}>
          <Image alt="FitBazar logo" source={iconAsset} style={styles.brandMark} />
          <Text style={styles.logo}>FIT BAZAR</Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable accessibilityLabel={`Notifications, ${unreadNotificationCount} unread`} accessibilityRole="button" onPress={() => router.push("/notifications")} style={styles.actionButton}>
            <Ionicons name="notifications-outline" size={21} color={colors.ink} />
            {unreadNotificationCount > 0 ? <View style={styles.notificationBadge}><Text style={styles.notificationBadgeText}>{unreadNotificationCount > 9 ? "9+" : unreadNotificationCount}</Text></View> : null}
          </Pressable>
          <Pressable accessibilityLabel={`Shopping cart, ${cartCount} items`} accessibilityRole="button" onPress={() => router.push("/cart")} style={styles.actionButton}>
            <Ionicons name="bag-handle-outline" size={21} color={colors.ink} />
            {cartCount > 0 ? <View style={styles.cartBadge}><Text style={styles.cartBadgeText}>{cartCount > 99 ? "99+" : cartCount}</Text></View> : null}
          </Pressable>
        </View>
      </View>

      <Pressable accessibilityRole="button" onPress={() => router.push("/search")} style={styles.search}>
        <Ionicons name="search-outline" size={18} color={colors.inkMuted} />
        <Text style={styles.searchText}>Search shops and styles</Text>
      </Pressable>

      {Boolean(heroImageUrl) && <Pressable accessibilityRole="button" onPress={openHero} style={styles.hero}>
        <View style={styles.heroMedia}>
          {banner?.imageUrl || heroProduct?.images?.[0] ? (
            <Image alt={banner?.title || settings?.heroTitle || "FitBazar featured collection"} cachePolicy="memory-disk" contentFit="cover" contentPosition="center" placeholder={{ blurhash: IMAGE_PLACEHOLDER }} source={optimizedImageUrl(heroImageUrl, 1200, 84)} style={styles.heroImage} transition={120} />
          ) : (
            <View style={styles.heroFallback}><Ionicons name="bag-handle-outline" size={48} color={colors.goldDark} /></View>
          )}
          {banners.length > 1 ? <View style={styles.bannerDots}>{banners.map((item, index) => <Pressable accessibilityLabel={`Show banner ${index + 1}`} key={item.id} onPress={() => setActiveBanner(index)} style={[styles.bannerDot, index === activeBanner && styles.bannerDotActive]} />)}</View> : null}
        </View>
        <View style={styles.heroCopy}>
          <View style={styles.heroCopyText}>
            <Text numberOfLines={2} style={styles.heroTitle}>{banner?.title || settings?.heroTitle || "Discover Style That Defines You"}</Text>
          </View>
          <View style={styles.heroButton}><Text style={styles.heroButtonText}>{settings?.heroPrimaryLabel || "Shop Now"}</Text><Ionicons name="arrow-forward" size={14} color={colors.ink} /></View>
        </View>
      </Pressable>}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryList}>
        {categoryItems.map((category) => {
          const normalized = normalizeCategory(category.name);
          const product = visualProducts.find((entry) => normalizeCategory(entry.category || "").includes(normalized) || normalized.includes(normalizeCategory(entry.category || "")));
          return (
            <Pressable key={category.id} accessibilityRole="button" onPress={() => router.push({ pathname: "/search", params: { category: category.name } })} style={styles.category}>
              <View style={styles.categoryCircle}>
                {category.image || product?.images?.[0] ? <Image alt={`${category.name} category`} cachePolicy="memory-disk" contentFit="cover" source={optimizedImageUrl(category.image || product?.images?.[0] || "", 160)} style={styles.categoryImage} /> : <Ionicons name="shirt-outline" size={25} color={colors.ink} />}
              </View>
              <Text numberOfLines={1} style={styles.categoryText}>{category.name.replace("'s Fashion", "")}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {windows.length > 0 && <View>
        <SectionHeader title="Shop windows" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={228} decelerationRate="fast" contentContainerStyle={{gap:12}}>
          {windows.map(shop => <Pressable key={shop.slug} accessibilityRole="button" accessibilityLabel={`Visit ${shop.name}`} onPress={() => router.push({ pathname:"/shop", params:{slug:shop.slug} })} style={({pressed}) => ({width:216,opacity:pressed ? 0.85 : 1})}>
            <Image alt={shop.name} source={optimizedImageUrl(shop.photo,720)} contentFit="cover" cachePolicy="memory-disk" transition={140} style={{width:"100%",aspectRatio:1.25,borderRadius:8}} />
            <View style={{flexDirection:"row",alignItems:"center",paddingVertical:8,gap:8}}><Text numberOfLines={1} style={[styles.brandName,{flex:1}]}>{shop.name}</Text><Ionicons name="arrow-forward" size={18} color={colors.goldDark}/></View>
          </Pressable>)}
        </ScrollView>
      </View>}
      {Boolean(storefront.data?.creators?.length) && <>
        <SectionHeader title="Creator galleries" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.brandList}>
          {storefront.data?.creators?.map(shop => <View key={shop.id} style={{ width: 224 }}>
            <View style={{ flexDirection: "row", gap: 4 }}>
              {shop.products.slice(0,2).map(product => <Pressable accessibilityRole="button" accessibilityLabel={product.name} key={product.slug} onPress={() => router.push(`/product/${product.slug}`)} style={{width:110}}>
                <Image alt={product.name} source={optimizedImageUrl(product.images[0] || "", 360)} contentFit="cover" cachePolicy="memory-disk" style={{width:110,height:144,borderRadius:4}} />
              </Pressable>)}
            </View>
            <Pressable accessibilityRole="button" onPress={() => router.push({ pathname:"/shop", params:{slug:shop.slug} })} style={{paddingVertical:8}}>
              <Text style={styles.brandName}>{shop.shopName}</Text><Text>@{shop.tiktok}</Text>
            </Pressable>
          </View>)}
        </ScrollView>
      </>}


      {heroProduct ? (
        <Pressable accessibilityLabel="Open Style Reel" accessibilityRole="button" onPress={() => router.push("/style-reel")} style={styles.styleReel}>
          <Image
            alt=""
            cachePolicy="memory-disk"
            contentFit="cover"
            source={optimizedImageUrl(heroProduct.images?.[0] || "", 720, 82)}
            style={styles.styleReelImage}
          />
          <View style={styles.styleReelShade} />
          <View style={styles.styleReelCopy}>
            <View style={styles.styleReelLabel}><Ionicons name="sparkles" color={colors.gold} size={13} /><Text style={styles.styleReelLabelText}>NEW: STYLE REEL</Text></View>
            <Text style={styles.styleReelTitle}>Swipe into your next look.</Text>
            <Text style={styles.styleReelBody}>A full-screen stream of real FitBazar drops, curated for fast discovery.</Text>
          </View>
          <View style={styles.styleReelButton}><Ionicons name="play" color={colors.ink} size={17} /></View>
        </Pressable>
      ) : null}

      <SectionHeader title="Top picks for you" onViewAll={() => router.push("/search")} />
      {visualProducts.length ? <ProductGrid products={featuredProducts.length ? featuredProducts : popularProducts} /> : <Text style={styles.muted}>{featured.isLoading ? "Loading products..." : "Products are being curated."}</Text>}

      {flashSale.data?.products.length ? <><SectionHeader title="Flash Sale" onViewAll={() => router.push("/search")} /><ProductGrid products={flashSale.data.products} /></> : null}

      <SectionHeader title="Popular Products" onViewAll={() => router.push("/search")} />
      {popularProducts.length ? <ProductGrid products={popularProducts} /> : <Text style={styles.muted}>{popular.isLoading ? "Loading products..." : "Products are being curated."}</Text>}

      {brands.data?.vendors.length ? <><SectionHeader title="Top Brands" /><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.brandList}>{brands.data.vendors.map((vendor) => <Pressable accessibilityRole="button" key={vendor.id} disabled={!vendor.slug} onPress={() => vendor.slug && router.push({ pathname:"/shop", params:{slug:vendor.slug} })} style={styles.brandCard}>{vendor.logo ? <Image alt={`${vendor.shopName} logo`} cachePolicy="memory-disk" contentFit="contain" source={optimizedImageUrl(vendor.logo, 180)} style={styles.brandLogo} /> : <Text style={styles.brandInitial}>{vendor.shopName.slice(0, 1)}</Text>}<Text numberOfLines={1} style={styles.brandName}>{vendor.shopName}</Text></Pressable>)}</ScrollView></> : null}

      {recentlyViewed.length ? <><SectionHeader title="Recently Viewed" onViewAll={() => router.push("/recently-viewed")} /><ProductGrid products={recentlyViewed} /></> : null}
      {recommended.data?.products.length ? <><SectionHeader title="Recommended for You" /><ProductGrid products={recommended.data.products} /></> : null}

      <View style={styles.trustRow}>
        <View style={styles.trustItem}><Ionicons name="ribbon-outline" size={22} color={colors.goldDark}/><Text style={styles.trustText}>100% Original</Text></View>
        <View style={styles.trustItem}><Ionicons name="lock-closed-outline" size={22} color={colors.goldDark}/><Text style={styles.trustText}>Secure Payments</Text></View>
        <View style={styles.trustItem}><Ionicons name="refresh-outline" size={22} color={colors.goldDark}/><Text style={styles.trustText}>Easy Returns</Text></View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { paddingTop: spacing.xs, gap: spacing.md },
  announcement: { minHeight: 34, alignItems: "center", justifyContent: "center", marginHorizontal: -spacing.lg, marginTop: -spacing.xs, backgroundColor: colors.ink, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs },
  announcementText: { color: colors.surface, fontSize: 11, fontWeight: "700", textAlign: "center" },
  header: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  brand: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  brandMark: { width: 30, height: 30, borderRadius: 4 },
  logo: { color: colors.ink, fontSize: 18, fontWeight: "900", letterSpacing: 0 },
  iconButton: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  headerActions: { flexDirection: "row" },
  actionButton: { width: 36, height: 38, alignItems: "center", justifyContent: "center" },
  notificationBadge: { position: "absolute", top: 0, right: 0, minWidth: 16, height: 16, alignItems: "center", justifyContent: "center", borderRadius: 8, borderWidth: 1.5, borderColor: colors.surface, backgroundColor: "#C62828", paddingHorizontal: 3 },
  notificationBadgeText: { color: colors.surface, fontSize: 8, fontWeight: "900" },
  cartBadge: { position: "absolute", top: 0, right: -1, minWidth: 17, height: 17, alignItems: "center", justifyContent: "center", borderRadius: 9, borderWidth: 1.5, borderColor: colors.surface, backgroundColor: colors.goldDark, paddingHorizontal: 3 },
  cartBadgeText: { color: colors.surface, fontSize: 9, fontWeight: "900" },
  search: { minHeight: 42, flexDirection: "row", alignItems: "center", gap: spacing.sm, borderRadius: radius.sm, backgroundColor: colors.mist, paddingHorizontal: spacing.md },
  searchText: { flex: 1, color: colors.inkMuted, fontSize: 12 },
  hero: { overflow: "hidden", borderWidth: 1, borderColor: "rgba(185,135,69,0.35)", borderRadius: radius.md, backgroundColor: colors.ink, ...shadow },
  heroMedia: { height: 150, overflow: "hidden", backgroundColor: "#EDE3D7" },
  heroImage: { width: "100%", height: "100%" },
  heroImageFade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 70, backgroundColor: "rgba(16,24,39,0.16)" },
  heroFallback: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.mist },
  heroBadge: { position: "absolute", left: spacing.md, top: spacing.md, minHeight: 28, flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, backgroundColor: "rgba(16,24,39,0.82)", paddingHorizontal: 10 },
  heroBadgeText: { color: colors.surface, fontSize: 10, fontWeight: "900" },
  heroCopy: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, backgroundColor: colors.ink },
  heroCopyText: { minWidth: 0, flex: 1, gap: 4 },
  heroEyebrow: { color: colors.gold, fontSize: 10, fontWeight: "900", textTransform: "uppercase" },
  heroTitle: { color: colors.surface, fontSize: 18, fontWeight: "900", lineHeight: 23 },
  heroBody: { color: "rgba(255,255,255,0.72)", fontSize: 11, lineHeight: 16 },
  heroButton: { minWidth: 92, minHeight: 34, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, borderRadius: radius.sm, backgroundColor: colors.gold, paddingHorizontal: spacing.sm },
  heroButtonText: { color: colors.ink, fontSize: 12, fontWeight: "900" },
  bannerDots: { position: "absolute", right: spacing.md, bottom: spacing.sm, flexDirection: "row", gap: 5, borderRadius: 999, backgroundColor: "rgba(16,24,39,0.22)", paddingHorizontal: 7, paddingVertical: 5 },
  bannerDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.78)" },
  bannerDotActive: { width: 18, backgroundColor: colors.gold },
  categoryList: { gap: spacing.sm, paddingVertical: spacing.xs, paddingRight: spacing.lg },
  category: { width: 54, alignItems: "center", gap: 4 },
  categoryCircle: { width: 44, height: 44, overflow: "hidden", alignItems: "center", justifyContent: "center", borderRadius: 22, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  categoryImage: { width: "100%", height: "100%" },
  categoryText: { width: 58, color: colors.ink, fontSize: 9.5, fontWeight: "700", textAlign: "center" },
  styleReel: { minHeight: 146, overflow: "hidden", justifyContent: "flex-end", borderRadius: radius.md, backgroundColor: colors.ink, ...shadow },
  styleReelImage: { position: "absolute", top: 0, right: 0, bottom: 0, width: "48%" },
  styleReelShade: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(16,24,39,0.46)" },
  styleReelCopy: { width: "72%", gap: 5, padding: spacing.lg },
  styleReelLabel: { alignSelf: "flex-start", minHeight: 24, flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.1)", paddingHorizontal: 8 },
  styleReelLabelText: { color: colors.surface, fontSize: 9, fontWeight: "900" },
  styleReelTitle: { color: colors.surface, fontSize: 20, fontWeight: "900", lineHeight: 24 },
  styleReelBody: { color: "rgba(255,255,255,0.78)", fontSize: 11, lineHeight: 16 },
  styleReelButton: { position: "absolute", right: spacing.lg, bottom: spacing.lg, width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: 21, backgroundColor: colors.gold },
  sectionHeader: { minHeight: 28, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: "900" },
  link: { color: colors.goldDark, fontSize: 12, fontWeight: "800" },
  productGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: spacing.md },
  brandList: { gap: spacing.sm, paddingRight: spacing.lg },
  brandCard: { width: 108, minHeight: 92, alignItems: "center", justifyContent: "center", gap: spacing.xs, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface, padding: spacing.sm },
  brandLogo: { width: 58, height: 50 },
  brandInitial: { color: colors.goldDark, fontSize: 26, fontWeight: "900" },
  brandName: { width: "100%", color: colors.ink, fontSize: 10, fontWeight: "800", textAlign: "center" },
  muted: { color: colors.inkMuted },
  trustRow: { flexDirection: "row", gap: spacing.sm, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  trustItem: { flex: 1, minHeight: 70, alignItems: "center", justifyContent: "center", gap: spacing.xs, borderTopWidth: 1, borderTopColor: colors.line, padding: spacing.xs },
  trustText: { color: colors.ink, fontSize: 10, fontWeight: "800", textAlign: "center" },
});
