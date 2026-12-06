import { NextResponse } from "next/server";
import { requireMobileCustomer } from "@/lib/mobile-api-auth";
import { getBearerToken, MobileAuthError } from "@/lib/mobile-auth";
import { requireCustomerSession } from "@/lib/server-auth";
import { deliveryAreaDetails, deliveryAreaSuggestions, normalizeDeliveryComponents } from "@/lib/delivery-places";

export const dynamic = "force-dynamic";

async function authorize(request: Request) {
  if (getBearerToken(request.headers)) return requireMobileCustomer(request);
  const auth = await requireCustomerSession();
  return "error" in auth ? null : auth.session.user;
}

export async function GET(request: Request) {
  try {
    const user = await authorize(request);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const apiKey = process.env.GOOGLE_MAPS_API_KEY;

    const { searchParams } = new URL(request.url);
    const placeId = (searchParams.get("placeId") || "").trim();
    if (placeId) {
      if (placeId.startsWith("area:")) {
        const area = deliveryAreaDetails(placeId);
        return area ? NextResponse.json({ place: area }) : NextResponse.json({ error: "That delivery area was not found." }, { status: 404 });
      }
      if (!apiKey) return NextResponse.json({ error: "Select a Kathmandu delivery area or try search again." }, { status: 503 });
      if (placeId.length > 512) return NextResponse.json({ error: "Invalid place selection." }, { status: 400 });
      const sessionToken = (searchParams.get("sessionToken") || "").slice(0, 100);
      const suffix = sessionToken ? `?${new URLSearchParams({ sessionToken })}` : "";
      const response = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}${suffix}`, {
        headers: { "X-Goog-Api-Key": apiKey, "X-Goog-FieldMask": "id,displayName,formattedAddress,location,addressComponents" },
        signal: AbortSignal.timeout(5000),
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) return NextResponse.json({ error: "Could not load that mapped address." }, { status: 502 });
      const components = (data.addressComponents || []) as Array<{ types: string[]; longText: string }>;
      const part = (type: string) => components.find((item) => item.types.includes(type))?.longText || "";
      const delivery = normalizeDeliveryComponents(part("administrative_area_level_2"), part("locality"), part("administrative_area_level_1"), part("postal_code"));
      return NextResponse.json({ place: { formattedAddress: data.formattedAddress || data.displayName?.text, location: data.location, ...delivery } }, { headers: { "Cache-Control": "private, no-store" } });
    }

    const input = (searchParams.get("input") || "").trim().slice(0, 180);
    const fallback = deliveryAreaSuggestions(input);
    if (!apiKey || input.length < 3 || fallback.length) return NextResponse.json({ suggestions: fallback });
    const token = (searchParams.get("sessionToken") || "").slice(0, 100);
    const response = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat.mainText.text,suggestions.placePrediction.structuredFormat.secondaryText.text",
      },
      body: JSON.stringify({ input, includedRegionCodes: ["np"], regionCode: "np", languageCode: "en", ...(token ? { sessionToken: token } : {}) }),
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    }).catch(() => null);
    if (!response?.ok) return NextResponse.json({ suggestions: fallback });
    const data = await response.json();
    const suggestions = Array.isArray(data.suggestions) ? data.suggestions.flatMap((entry: Record<string, unknown>) => {
      const prediction = entry.placePrediction as Record<string, unknown> | undefined;
      if (!prediction || typeof prediction.placeId !== "string") return [];
      const text = prediction.text as { text?: string } | undefined;
      const format = prediction.structuredFormat as { mainText?: { text?: string }; secondaryText?: { text?: string } } | undefined;
      return [{ placeId: prediction.placeId, description: text?.text || "", mainText: format?.mainText?.text || text?.text || "", secondaryText: format?.secondaryText?.text || "" }];
    }) : [];
    return NextResponse.json({ suggestions: [...fallback, ...suggestions].slice(0, 10) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof MobileAuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Google Places proxy failed:", error);
    return NextResponse.json({ error: "Address search is unavailable right now." }, { status: 502 });
  }
}
