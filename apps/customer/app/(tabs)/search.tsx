import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { useInfiniteQuery } from "@tanstack/react-query";
import { FlashList } from "@shopify/flash-list";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { PublicSearchQuery, SearchSuggestionDto } from "@fitbazar/shared-types";
import { api } from "@/api/client";
import { EmptyState } from "@/components/EmptyState";
import { ProductCard } from "@/components/ProductCard";
import { Screen } from "@/components/Screen";
import { colors, radius, spacing } from "@/styles/theme";
import { money } from "@/utils/format";
import { IMAGE_PLACEHOLDER, optimizedImageUrl } from "@/utils/image";

const RECENT_SEARCHES_KEY = "fitbazar.customer.recentSearches";
const sortOptions = [
  { label: "Popular", value: "popular" },
  { label: "Newest", value: "newest" },
  { label: "Price low", value: "price_asc" },
];

export default function SearchScreen() {
  const params = useLocalSearchParams<{ category?: string }>();
  const routeCategory = Array.isArray(params.category) ? params.category[0] : params.category;
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [sort, setSort] = useState("popular");
  const [category, setCategory] = useState(routeCategory);
  const [size, setSize] = useState<string>();
  const [color, setColor] = useState<string>();
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [inStock, setInStock] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => setCategory(routeCategory), [routeCategory]);
  useEffect(() => {
    void AsyncStorage.getItem(RECENT_SEARCHES_KEY).then((raw) => {
      if (!raw) return;
      try {
        const values = JSON.parse(raw) as string[];
        if (Array.isArray(values)) setRecentSearches(values.slice(0, 8));
      } catch {
        return;
      }
    });
  }, []);

  const request = useMemo<Omit<PublicSearchQuery, "page">>(
    () => ({
      q: debouncedQuery || undefined,
      category,
      sort,
      size: size ? [size] : undefined,
      color: color ? [color] : undefined,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      inStock: inStock || undefined,
      limit: 20,
    }),
    [category, color, debouncedQuery, inStock, maxPrice, minPrice, size, sort],
  );

  const results = useInfiniteQuery({
    queryKey: ["search", request],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      if (request.q) return api.search({ ...request, page: pageParam });
      const page = await api.products({
        category: request.category,
        sort: request.sort,
        size: request.size,
        color: request.color,
        minPrice: request.minPrice,
        maxPrice: request.maxPrice,
        inStock: request.inStock,
        page: pageParam,
        limit: request.limit,
      });
      return { ...page, vendors: [], categories: [], query: "", suggestions: [] };
    },
    getNextPageParam: (lastPage) => lastPage.page < lastPage.totalPages ? lastPage.page + 1 : undefined,
  });
  const products = useMemo(() => results.data?.pages.flatMap((page) => page.products) ?? [], [results.data]);
  const firstPage = results.data?.pages[0];
  const suggestions = firstPage?.suggestions ?? [];
  const showSuggestions =
    searchFocused &&
    query.trim().length >= 2 &&
    debouncedQuery === query.trim() &&
    firstPage?.query === debouncedQuery &&
    suggestions.length > 0;
  const availableSizes = firstPage?.filters?.sizes.slice(0, 10) ?? [];
  const availableColors = firstPage?.filters?.colors.slice(0, 10) ?? [];

  async function rememberSearch(value = query.trim()) {
    if (!value) return;
    const next = [value, ...recentSearches.filter((item) => item.toLowerCase() !== value.toLowerCase())].slice(0, 8);
    setRecentSearches(next);
    await AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next)).catch(() => undefined);
  }

  async function openSuggestion(suggestion: SearchSuggestionDto) {
    setSearchFocused(false);
    await rememberSearch(suggestion.query);
    if (suggestion.type === "product" && suggestion.slug) {
      router.push(`/product/${suggestion.slug}`);
      return;
    }
    setQuery("");
    setCategory(suggestion.label);
  }

  function clearFilters() {
    setCategory(undefined);
    setSize(undefined);
    setColor(undefined);
    setMinPrice("");
    setMaxPrice("");
    setInStock(false);
  }

  return (
    <Screen contentStyle={styles.screen} scroll={false}>
      <View style={styles.header}>
        <View><Text style={styles.title}>{category || "Shop"}</Text><Text style={styles.subtitle}>{firstPage?.total ?? 0} products</Text></View>
        <Pressable accessibilityLabel="Open filters" accessibilityRole="button" onPress={() => setShowFilters((value) => !value)} style={[styles.filterButton, showFilters && styles.filterButtonActive]}><Ionicons name="options-outline" size={20} color={showFilters ? colors.surface : colors.ink} /></Pressable>
      </View>

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={20} color={colors.inkMuted} />
        <TextInput
          autoCapitalize="none"
          autoCorrect={false}
          onBlur={() => setTimeout(() => setSearchFocused(false), 120)}
          onChangeText={setQuery}
          onFocus={() => setSearchFocused(true)}
          onSubmitEditing={() => {
            void rememberSearch(firstPage?.resolvedQuery || query.trim());
            setSearchFocused(false);
          }}
          placeholder="Search products, brands and styles..."
          placeholderTextColor={colors.inkMuted}
          returnKeyType="search"
          style={styles.input}
          value={query}
        />
        {query ? <Pressable accessibilityLabel="Clear search" accessibilityRole="button" onPress={() => setQuery("")} style={styles.clearButton}><Ionicons name="close-circle" size={20} color={colors.inkMuted} /></Pressable> : null}
      </View>

      {showSuggestions ? (
        <View style={styles.suggestions}>
          {firstPage?.resolvedQuery ? <Text style={styles.suggestionHeading}>Top matches for &quot;{firstPage.resolvedQuery}&quot;</Text> : null}
          {suggestions.slice(0, 5).map((suggestion, index) => (
            <Pressable
              accessibilityRole="button"
              key={`${suggestion.type}-${suggestion.slug || suggestion.label}-${index}`}
              onPress={() => void openSuggestion(suggestion)}
              style={({ pressed }) => [styles.suggestionRow, pressed && styles.suggestionPressed]}
            >
              {suggestion.type === "product" ? (
                suggestion.image ? (
                  <Image
                    alt={suggestion.label}
                    cachePolicy="memory-disk"
                    contentFit="cover"
                    placeholder={{ blurhash: IMAGE_PLACEHOLDER }}
                    source={optimizedImageUrl(suggestion.image, 96)}
                    style={styles.suggestionImage}
                    transition={80}
                  />
                ) : <View style={styles.suggestionImage} />
              ) : (
                <View style={styles.suggestionIcon}><Ionicons name="grid-outline" size={17} color={colors.goldDark} /></View>
              )}
              <View style={styles.suggestionCopy}>
                <Text numberOfLines={1} style={styles.suggestionLabel}>{suggestion.label}</Text>
                {suggestion.meta ? <Text numberOfLines={1} style={styles.suggestionMeta}>{suggestion.meta}</Text> : null}
              </View>
              {suggestion.price !== undefined ? <Text style={styles.suggestionPrice}>{money(suggestion.price)}</Text> : null}
              <Ionicons name="arrow-forward" size={15} color={colors.inkMuted} />
            </Pressable>
          ))}
        </View>
      ) : null}

      {!query && recentSearches.length ? <ScrollView horizontal style={styles.chipScroller} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>{recentSearches.map((term) => <Pressable key={term} onPress={() => { setQuery(term); void rememberSearch(term); }} style={styles.recentChip}><Ionicons name="time-outline" size={14} color={colors.inkMuted} /><Text style={styles.recentText}>{term}</Text></Pressable>)}</ScrollView> : null}

      <ScrollView horizontal style={styles.chipScroller} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {category ? <Pressable onPress={() => setCategory(undefined)} style={styles.categoryChip}><Ionicons name="close" size={13} color={colors.surface} /><Text style={styles.categoryChipText}>{category}</Text></Pressable> : null}
        {sortOptions.map((option) => <Pressable key={option.value} onPress={() => setSort(option.value)} style={[styles.chip, sort === option.value && styles.chipActive]}><Text style={[styles.chipText, sort === option.value && styles.chipTextActive]}>{option.label}</Text></Pressable>)}
      </ScrollView>

      {showFilters ? <View style={styles.filtersPanel}>
        <View style={styles.priceRow}><TextInput keyboardType="numeric" onChangeText={setMinPrice} placeholder="Min price" placeholderTextColor={colors.inkMuted} style={styles.priceInput} value={minPrice} /><TextInput keyboardType="numeric" onChangeText={setMaxPrice} placeholder="Max price" placeholderTextColor={colors.inkMuted} style={styles.priceInput} value={maxPrice} /></View>
        {availableSizes.length ? <ScrollView horizontal style={styles.chipScroller} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>{availableSizes.map((value) => <Pressable key={value} onPress={() => setSize(size === value ? undefined : value)} style={[styles.smallChip, size === value && styles.chipActive]}><Text style={[styles.chipText, size === value && styles.chipTextActive]}>{value}</Text></Pressable>)}</ScrollView> : null}
        {availableColors.length ? <ScrollView horizontal style={styles.chipScroller} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>{availableColors.map((value) => <Pressable key={value} onPress={() => setColor(color === value ? undefined : value)} style={[styles.smallChip, color === value && styles.chipActive]}><Text style={[styles.chipText, color === value && styles.chipTextActive]}>{value}</Text></Pressable>)}</ScrollView> : null}
        <View style={styles.filterFooter}><Pressable onPress={() => setInStock((value) => !value)} style={styles.stockToggle}><Ionicons name={inStock ? "checkbox" : "square-outline"} size={20} color={colors.ink} /><Text style={styles.stockText}>In stock only</Text></Pressable><Pressable onPress={clearFilters}><Text style={styles.clearText}>Clear filters</Text></Pressable></View>
      </View> : null}

      <FlashList
        data={products}
        keyExtractor={(item) => item.id}
        numColumns={2}
        style={styles.list}
        onEndReached={() => { if (results.hasNextPage && !results.isFetchingNextPage) void results.fetchNextPage(); }}
        onEndReachedThreshold={0.55}
        onRefresh={() => void results.refetch()}
        refreshing={results.isRefetching && !results.isFetchingNextPage}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => <View style={styles.cell}><ProductCard fill product={item} /></View>}
        ListEmptyComponent={results.isLoading ? <ActivityIndicator color={colors.gold} style={styles.loader} /> : <EmptyState title="No products found" message="Try another search or clear a filter." />}
        ListFooterComponent={results.isFetchingNextPage ? <ActivityIndicator color={colors.gold} style={styles.loader} /> : null}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingTop: spacing.xs, paddingBottom: 0, gap: spacing.xs },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { color: colors.ink, fontSize: 23, fontWeight: "900" },
  subtitle: { color: colors.inkMuted, fontSize: 12 },
  filterButton: { width: 38, height: 38, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface },
  filterButtonActive: { borderColor: colors.ink, backgroundColor: colors.ink },
  searchBox: { minHeight: 42, flexDirection: "row", alignItems: "center", gap: spacing.sm, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface, paddingHorizontal: spacing.md },
  input: { flex: 1, minHeight: 40, color: colors.ink, fontSize: 13, paddingVertical: 0 },
  clearButton: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  suggestions: { overflow: "hidden", borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface },
  suggestionHeading: { color: colors.goldDark, fontSize: 10, fontWeight: "900", paddingHorizontal: spacing.sm, paddingTop: 8, paddingBottom: 3 },
  suggestionRow: { minHeight: 50, flexDirection: "row", alignItems: "center", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: spacing.sm, paddingVertical: 5 },
  suggestionPressed: { backgroundColor: colors.mist },
  suggestionImage: { width: 36, height: 42, borderRadius: 4, backgroundColor: colors.mist },
  suggestionIcon: { width: 36, height: 36, alignItems: "center", justifyContent: "center", borderRadius: 18, backgroundColor: "#FFF9ED" },
  suggestionCopy: { flex: 1, minWidth: 0 },
  suggestionLabel: { color: colors.ink, fontSize: 12, fontWeight: "900" },
  suggestionMeta: { color: colors.inkMuted, fontSize: 10, marginTop: 2 },
  suggestionPrice: { color: colors.ink, fontSize: 11, fontWeight: "900" },
  chipScroller: { flexGrow: 0, maxHeight: 34 },
  chips: { alignItems: "center", gap: spacing.xs, paddingRight: spacing.md },
  chip: { minWidth: 0, minHeight: 28, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line, borderRadius: 999, backgroundColor: colors.surface, paddingHorizontal: 9 },
  categoryChip: { minHeight: 28, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 999, backgroundColor: colors.goldDark, paddingHorizontal: 9 },
  categoryChipText: { color: colors.surface, fontSize: 11, fontWeight: "900" },
  smallChip: { minWidth: 0, minHeight: 26, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line, borderRadius: 999, backgroundColor: colors.surface, paddingHorizontal: 8 },
  chipActive: { borderColor: colors.ink, backgroundColor: colors.ink },
  chipText: { color: colors.ink, fontSize: 11, fontWeight: "800" },
  chipTextActive: { color: colors.surface },
  recentChip: { minHeight: 28, flexDirection: "row", alignItems: "center", gap: spacing.xs, borderRadius: 999, backgroundColor: colors.mist, paddingHorizontal: 9 },
  recentText: { color: colors.inkMuted, fontSize: 11 },
  filtersPanel: { gap: spacing.xs, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, backgroundColor: colors.surface, padding: spacing.sm },
  priceRow: { flexDirection: "row", gap: spacing.sm },
  priceInput: { flex: 1, minHeight: 36, borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, color: colors.ink, paddingHorizontal: spacing.sm },
  filterFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  stockToggle: { minHeight: 34, flexDirection: "row", alignItems: "center", gap: spacing.xs },
  stockText: { color: colors.ink, fontSize: 12, fontWeight: "800" },
  clearText: { color: colors.danger, fontSize: 12, fontWeight: "800" },
  list: { flex: 1 },
  listContent: { paddingTop: 2, paddingBottom: spacing.xxl },
  cell: { flex: 1, padding: 4 },
  loader: { marginVertical: spacing.xl },
});
