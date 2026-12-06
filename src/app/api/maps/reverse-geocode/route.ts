import { NextResponse } from "next/server";
import { requireMobileCustomer } from "@/lib/mobile-api-auth";
import { getBearerToken, MobileAuthError } from "@/lib/mobile-auth";
import { requireCustomerSession } from "@/lib/server-auth";
import { approximateDeliveryArea, normalizeDeliveryComponents } from "@/lib/delivery-places";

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

    const params = new URL(request.url).searchParams;
    const latitude = Number(params.get("latitude"));
    const longitude = Number(params.get("longitude"));
    if (!params.get("latitude")?.trim() || !params.get("longitude")?.trim() || !Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      return NextResponse.json({ error: "Location coordinates are invalid." }, { status: 400 });
    }
    const fallback = () => {
      const nearby = approximateDeliveryArea(latitude, longitude);
      return nearby ? NextResponse.json(nearby, { headers: { "Cache-Control": "private, no-store" } })
        : NextResponse.json({ error: "GPS location saved. Select a nearby area or enter your delivery address." }, { status: 404 });
    };
    if (!apiKey) return fallback();
    const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
    url.searchParams.set("latlng", `${latitude},${longitude}`);
    url.searchParams.set("key", apiKey);
    url.searchParams.set("region", "np");
    url.searchParams.set("language", "en");
    const response = await fetch(url, { signal: AbortSignal.timeout(5000), cache: "no-store" }).catch(() => null);
    const data = response?.ok ? await response.json().catch(() => null) : null;
    if (data?.status !== "OK" || !data.results?.[0]) return fallback();
    const result = data.results[0];
    const components = (result.address_components || []) as Array<{ long_name: string; types: string[] }>;
    const component = (type: string) => components.find((entry) => entry.types.includes(type))?.long_name || "";
    return NextResponse.json({
      formattedAddress: result.formatted_address,
      ...normalizeDeliveryComponents(component("administrative_area_level_2"), component("locality"), component("administrative_area_level_1"), component("postal_code")),
      latitude,
      longitude,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof MobileAuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Google reverse geocoding failed:", error);
    return NextResponse.json({ error: "Location lookup is unavailable right now." }, { status: 502 });
  }
}
