import { useState } from "react";
import { Image } from "expo-image";
import Ionicons from "@expo/vector-icons/Ionicons";
import { optimizedImageUrl } from "@/utils/image";
import { ActivityIndicator, Alert, Linking, Share, Pressable, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import type { PublicProductSummary } from "@fitbazar/shared-types";
import { Screen } from "@/components/Screen";
import { ProductCard } from "@/components/ProductCard";
import { api } from "@/api/client";
import { colors, spacing } from "@/styles/theme";

type Shop = { banner?:string;logo?:string;district?:string;category?:string; shopName: string; description?: string; tiktok?: string; whatsapp?: string; instagram?: string };
export default function ShopScreen() {
  const [tab,setTab] = useState<"Products"|"About">("Products");
  const { slug } = useLocalSearchParams<{slug: string}>();
  const shop = useQuery({
    queryKey: ["shop", slug], enabled: Boolean(slug),
    queryFn: () => api.get<{ vendor: Shop; products: PublicProductSummary[] }>("/api/vendors/" + encodeURIComponent(slug) + "?sort=newest"),
  });
  if (shop.isLoading) return <Screen><ActivityIndicator /></Screen>;
  if (!shop.data) return <Screen><Text>Shop unavailable.</Text><Pressable onPress={() => void shop.refetch()}><Text>Try again</Text></Pressable></Screen>;
  const { vendor, products } = shop.data;
  return <Screen style={{backgroundColor:colors.surface}}>
    {vendor.banner && <Image alt={vendor.shopName} source={optimizedImageUrl(vendor.banner,960)} contentFit="cover" cachePolicy="memory-disk" style={{width:"100%",aspectRatio:2.6,borderRadius:8}}/>}
    <View style={{flexDirection:"row",alignItems:"center",gap:12}}>
      <View style={{width:56,height:56,borderRadius:28,overflow:"hidden",backgroundColor:colors.ink,alignItems:"center",justifyContent:"center"}}>{vendor.logo ? <Image alt="" source={optimizedImageUrl(vendor.logo,160)} style={{width:56,height:56}}/> : <Text style={{color:colors.gold,fontWeight:"800",fontSize:22}}>{vendor.shopName.slice(0,1)}</Text>}</View>
      <View style={{flex:1}}><Text accessibilityRole="header" style={{fontSize:24,fontWeight:"800",color:colors.ink}}>{vendor.shopName}</Text><Text style={{color:colors.inkMuted}}>{[vendor.category,vendor.district].filter(Boolean).join(" · ")}</Text></View>
    <Pressable accessibilityLabel="Share shop" accessibilityRole="button" onPress={() => void Share.share({message: vendor.shopName + " on Fit Bazar: https://www.fit-bazar.com/shop/" + encodeURIComponent(slug)}).catch(() => Alert.alert("Unable to share shop"))}>
      <Ionicons name="share-outline" size={22} color={colors.ink} style={{padding:10}}/>
    </Pressable>
    </View>
    <View accessibilityRole="tablist" style={{flexDirection:"row",borderBottomWidth:1,borderColor:colors.line}}>{(["Products","About"] as const).map(value=><Pressable key={value} accessibilityRole="tab" accessibilityState={{selected:tab===value}} onPress={()=>setTab(value)} style={{flex:1,alignItems:"center",padding:12,borderBottomWidth:2,borderColor:tab===value?colors.gold:"transparent"}}><Text style={{color:colors.ink,fontWeight:"700"}}>{value}</Text></Pressable>)}</View>
    {tab==="About" && <Text>{vendor.description || vendor.shopName}</Text>}
    <View style={{flexDirection:"row",flexWrap:"wrap",gap:spacing.md}}>
      {[[vendor.tiktok,"TikTok","https://www.tiktok.com/@"],[vendor.instagram,"Instagram","https://www.instagram.com/"],[vendor.whatsapp,"WhatsApp","https://wa.me/"]].map(([value,label,base]) => value && <Text key={label} accessibilityRole="link" style={{color:colors.goldDark,paddingVertical:10}} onPress={() => void Linking.openURL(base + encodeURIComponent(value)).catch(() => undefined)}>{label}</Text>)}
    </View>
    {tab==="Products" && (products.length ? <View style={{flexDirection:"row",flexWrap:"wrap",justifyContent:"space-between"}}>{products.map(item => <ProductCard key={item.id} product={item} compact />)}</View> : <Text>No public products yet.</Text>)}
  </Screen>;
}
