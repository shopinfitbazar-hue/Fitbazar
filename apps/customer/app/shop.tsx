import { ActivityIndicator, Alert, Linking, Share, Pressable, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import type { PublicProductSummary } from "@fitbazar/shared-types";
import { Screen } from "@/components/Screen";
import { ProductCard } from "@/components/ProductCard";
import { api } from "@/api/client";
import { colors, spacing } from "@/styles/theme";

type Shop = { shopName: string; description?: string; tiktok?: string; whatsapp?: string; instagram?: string };
export default function ShopScreen() {
  const { slug } = useLocalSearchParams<{slug: string}>();
  const shop = useQuery({
    queryKey: ["shop", slug], enabled: Boolean(slug),
    queryFn: () => api.get<{ vendor: Shop; products: PublicProductSummary[] }>("/api/vendors/" + encodeURIComponent(slug) + "?sort=newest"),
  });
  if (shop.isLoading) return <Screen><ActivityIndicator /></Screen>;
  if (!shop.data) return <Screen><Text>Shop unavailable.</Text><Pressable onPress={() => void shop.refetch()}><Text>Try again</Text></Pressable></Screen>;
  const { vendor, products } = shop.data;
  return <Screen>
    <Text accessibilityRole="header" style={{fontSize:24,fontWeight:"800",color:colors.ink}}>{vendor.shopName}</Text>
    <Pressable accessibilityRole="button" onPress={() => void Share.share({message: vendor.shopName + " on Fit Bazar: https://www.fit-bazar.com/shop/" + encodeURIComponent(slug)}).catch(() => Alert.alert("Unable to share shop"))}>
      <Text style={{color:colors.goldDark,paddingVertical:12}}>Share shop</Text>
    </Pressable>
    {vendor.description && <Text>{vendor.description}</Text>}
    <View style={{flexDirection:"row",flexWrap:"wrap",gap:spacing.md}}>
      {[[vendor.tiktok,"TikTok","https://www.tiktok.com/@"],[vendor.instagram,"Instagram","https://www.instagram.com/"],[vendor.whatsapp,"WhatsApp","https://wa.me/"]].map(([value,label,base]) => value && <Text key={label} accessibilityRole="link" style={{color:colors.goldDark,paddingVertical:10}} onPress={() => void Linking.openURL(base + encodeURIComponent(value)).catch(() => undefined)}>{label}</Text>)}
    </View>
    {products.length ? <View style={{flexDirection:"row",flexWrap:"wrap",justifyContent:"space-between"}}>{products.map(item => <ProductCard key={item.id} product={item} compact />)}</View> : <Text>No public products yet.</Text>}
  </Screen>;
}
