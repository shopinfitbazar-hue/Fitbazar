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
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Svg, Path, Rect } from "react-native-svg";
import { toQR } from "toqr";

type Shop = { id:string;slug:string;banner?:string;logo?:string;district?:string;category?:string; shopName: string; description?: string; tiktok?: string; whatsapp?: string; instagram?: string };
function ShopCode({id}:{id:string}) {
  const size=Math.sqrt(toQR(`https://www.fit-bazar.com/s/${encodeURIComponent(id)}`).length);
  const bits=toQR(`https://www.fit-bazar.com/s/${encodeURIComponent(id)}`);
  const path=Array.from(bits,(on,index)=>on?`M${index%size} ${Math.floor(index/size)}h1v1h-1z`:"").join("");
  return <Svg accessibilityLabel="Scan to open this Fit Bazar shop" width={160} height={160} viewBox={`-2 -2 ${size+4} ${size+4}`}><Rect x={-2} y={-2} width={size+4} height={size+4} fill="#fff"/><Path d={path} fill="#101827"/></Svg>;
}
export default function ShopScreen() {
  const [tab,setTab] = useState<"Products"|"About">("Products");
  const [showQr,setShowQr] = useState(false);
  const queryClient=useQueryClient();
  const { slug } = useLocalSearchParams<{slug: string}>();
  const shop = useQuery({
    queryKey: ["shop", slug], enabled: Boolean(slug),
    queryFn: () => api.get<{ vendor: Shop; products: PublicProductSummary[] }>("/api/vendors/" + encodeURIComponent(slug) + "?sort=newest"),
  });
  const community=useQuery({queryKey:["shop-community",slug],enabled:Boolean(slug),queryFn:()=>api.get<{followers:number;following:boolean}>("/api/vendors/"+encodeURIComponent(slug)+"/community")});
  const follow=useMutation({mutationFn:(value:boolean)=>api.post<{followers:number;following:boolean}>("/api/vendors/"+encodeURIComponent(slug)+"/community",{follow:value}),onSuccess:async data=>{queryClient.setQueryData(["shop-community",slug],data);}});
  if (shop.isLoading) return <Screen><ActivityIndicator /></Screen>;
  if (!shop.data) return <Screen><Text>Shop unavailable.</Text><Pressable onPress={() => void shop.refetch()}><Text>Try again</Text></Pressable></Screen>;
  const { vendor, products } = shop.data;
  return <Screen style={{backgroundColor:colors.surface}}>
    {vendor.banner && <Image alt={vendor.shopName} source={optimizedImageUrl(vendor.banner,960)} contentFit="cover" cachePolicy="memory-disk" style={{width:"100%",aspectRatio:2.6,borderRadius:8}}/>}
    <View style={{flexDirection:"row",alignItems:"center",gap:12}}>
      <View style={{width:56,height:56,borderRadius:28,overflow:"hidden",backgroundColor:colors.ink,alignItems:"center",justifyContent:"center"}}>{vendor.logo ? <Image alt="" source={optimizedImageUrl(vendor.logo,160)} style={{width:56,height:56}}/> : <Text style={{color:colors.gold,fontWeight:"800",fontSize:22}}>{vendor.shopName.slice(0,1)}</Text>}</View>
      <View style={{flex:1}}><Text accessibilityRole="header" style={{fontSize:24,fontWeight:"800",color:colors.ink}}>{vendor.shopName}</Text><Text style={{color:colors.inkMuted}}>{[vendor.category,vendor.district].filter(Boolean).join(" · ")}</Text><Text style={{color:colors.inkMuted,fontSize:12}}>{community.data?.followers ?? 0} followers</Text></View>
    <Pressable accessibilityLabel="Share shop" accessibilityRole="button" onPress={() => void Share.share({message: vendor.shopName + " on Fit Bazar: https://www.fit-bazar.com/shop/" + encodeURIComponent(slug)}).catch(() => Alert.alert("Unable to share shop"))}>
      <Ionicons name="share-outline" size={22} color={colors.ink} style={{padding:10}}/>
    </Pressable>
    </View>
    <View style={{flexDirection:"row",flexWrap:"wrap",alignItems:"center",gap:spacing.sm}}>
      <Pressable accessibilityRole="button" accessibilityState={{selected:Boolean(community.data?.following)}} disabled={follow.isPending} onPress={()=>follow.mutate(!community.data?.following)} style={{minHeight:42,flexDirection:"row",alignItems:"center",gap:8,borderRadius:6,backgroundColor:colors.ink,paddingHorizontal:14}}><Ionicons name={community.data?.following?"star":"star-outline"} size={17} color={colors.gold}/><Text style={{color:colors.surface,fontWeight:"800"}}>{community.data?.following?"Following":"Follow shop"}</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityState={{expanded:showQr}} onPress={()=>setShowQr(v=>!v)} style={{minHeight:42,flexDirection:"row",alignItems:"center",gap:8,borderWidth:1,borderColor:colors.line,borderRadius:6,paddingHorizontal:12}}><Ionicons name="qr-code-outline" size={18} color={colors.ink}/><Text style={{color:colors.ink,fontWeight:"700"}}>Shop QR</Text></Pressable>
    </View>
    {follow.error && <Text accessibilityRole="alert" style={{color:colors.danger}}>{follow.error.message}</Text>}
    {showQr && <View style={{alignItems:"center",gap:8,borderTopWidth:1,borderColor:colors.line,paddingTop:12}}><ShopCode id={vendor.id}/><Text style={{color:colors.inkMuted}}>Scan to visit {vendor.shopName}</Text></View>}
    <View accessibilityRole="tablist" style={{flexDirection:"row",borderBottomWidth:1,borderColor:colors.line}}>{(["Products","About"] as const).map(value=><Pressable key={value} accessibilityRole="tab" accessibilityState={{selected:tab===value}} onPress={()=>setTab(value)} style={{flex:1,alignItems:"center",padding:12,borderBottomWidth:2,borderColor:tab===value?colors.gold:"transparent"}}><Text style={{color:colors.ink,fontWeight:"700"}}>{value}</Text></Pressable>)}</View>
    {tab==="About" && <Text>{vendor.description || vendor.shopName}</Text>}
    <View style={{flexDirection:"row",flexWrap:"wrap",gap:spacing.sm}}>
      {[
        { value: vendor.whatsapp, label: "WhatsApp", icon: "logo-whatsapp" as const, url: (value: string) => `https://wa.me/${value.replace(/[^0-9]/g, "")}` },
        { value: vendor.tiktok, label: "TikTok", icon: "logo-tiktok" as const, url: (value: string) => `https://www.tiktok.com/@${encodeURIComponent(value.replace(/^@/, ""))}` },
        { value: vendor.instagram, label: "Instagram", icon: "logo-instagram" as const, url: (value: string) => `https://www.instagram.com/${encodeURIComponent(value.replace(/^@/, ""))}` },
      ].filter((item) => item.value).map((item) => <Pressable key={item.label} accessibilityRole="link" accessibilityLabel={`Open ${item.label} for ${vendor.shopName}`} onPress={() => void Linking.openURL(item.url(item.value || "")).catch(() => undefined)} style={{minHeight:42,flexDirection:"row",alignItems:"center",gap:7,borderWidth:1,borderColor:colors.line,borderRadius:6,paddingHorizontal:11}}><Ionicons name={item.icon} size={17} color={colors.goldDark}/><Text style={{color:colors.ink,fontWeight:"700"}}>{item.label}</Text></Pressable>)}
    </View>
    {tab==="Products" && (products.length ? <View style={{flexDirection:"row",flexWrap:"wrap",justifyContent:"space-between"}}>{products.map(item => <ProductCard key={item.id} product={item} compact />)}</View> : <Text>No public products yet.</Text>)}
  </Screen>;
}
