"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LocateFixed, MapPin, Search } from "lucide-react";

export type AddressLocation = {
  line1: string;
  district: string;
  zone: string;
  pincode: string;
  latitude: number | null;
  longitude: number | null;
};

type Suggestion = { placeId: string; description: string; mainText: string; secondaryText: string };
type MapsObject = {
  Map: new (element: HTMLElement, options: Record<string, unknown>) => MapInstance;
  Marker: new (options: Record<string, unknown>) => MarkerInstance;
  event: { clearInstanceListeners: (instance: object) => void };
};
type MapInstance = { setCenter: (position: { lat: number; lng: number }) => void; addListener: (event: string, callback: (event: { latLng?: { lat: () => number; lng: () => number } }) => void) => object };
type MarkerInstance = { setPosition: (position: { lat: number; lng: number }) => void; addListener: (event: string, callback: () => void) => object; getPosition: () => { lat: () => number; lng: () => number } | null };

declare global {
  interface Window { google?: { maps?: MapsObject } }
}

let mapsLoader: Promise<MapsObject> | null = null;

function loadGoogleMaps(key: string): Promise<MapsObject> {
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (!mapsLoader) {
    mapsLoader = new Promise<MapsObject>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>('script[data-fitbazar-google-maps="true"]');
      const script = existing || document.createElement("script");
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly`;
      script.async = true;
      script.dataset.fitbazarGoogleMaps = "true";
      script.onload = () => window.google?.maps ? resolve(window.google.maps) : reject(new Error("Google Maps did not load."));
      script.onerror = () => reject(new Error("Google Maps could not load."));
      if (!existing) document.head.appendChild(script);
    }).catch((error) => { mapsLoader = null; throw error; });
  }
  return mapsLoader as Promise<MapsObject>;
}

export function AddressLocationPicker({ value, onChange }: { value: AddressLocation; onChange: (next: Partial<AddressLocation>) => void }) {
  const [query, setQuery] = useState(value.line1);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [searchError, setSearchError] = useState("");
  const [locationMessage, setLocationMessage] = useState("");
  const [locating, setLocating] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const mapElement = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapInstance | null>(null);
  const markerRef = useRef<MarkerInstance | null>(null);
  const onChangeRef = useRef(onChange);
  const sessionToken = useRef(crypto.randomUUID());
  const mapKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_JS_API_KEY || "";
  const hasCoordinates = value.latitude !== null && value.longitude !== null;

  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);
  useEffect(() => { setQuery(value.line1); }, [value.line1]);

  useEffect(() => {
    if (!searchOpen) {
      setSuggestions([]);
      setSearchError("");
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError("");
      try {
        const url = new URLSearchParams({ input: query.trim(), sessionToken: sessionToken.current });
        const response = await fetch(`/api/maps/places?${url}`, { signal: controller.signal, cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Address search is unavailable.");
        if (!controller.signal.aborted) setSuggestions(data.suggestions || []);
      } catch (error) {
        if (!controller.signal.aborted) {
          setSuggestions([]);
          setSearchError(error instanceof Error ? error.message : "Address search is unavailable.");
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, query.trim().length < 3 ? 0 : 300);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, searchOpen]);

  const reverseGeocode = useCallback(async (latitude: number, longitude: number) => {
    onChangeRef.current({ latitude, longitude });
    try {
      const response = await fetch(`/api/maps/reverse-geocode?latitude=${latitude}&longitude=${longitude}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not read this map location.");
      onChangeRef.current({
        line1: data.formattedAddress || "",
        district: data.district || value.district,
        zone: data.zone || value.zone,
        pincode: data.pincode || value.pincode,
        latitude,
        longitude,
      });
      setLocationMessage(data.approximate ? "GPS saved. The suggested area is approximate." : "Current location selected.");
    } catch (error) {
      setLocationMessage(error instanceof Error ? error.message : "Location pinned; enter the readable address manually.");
    }
  }, [value.district, value.pincode, value.zone]);

  const selectSuggestion = async (suggestion: Suggestion) => {
    setSearchOpen(false);
    setSuggestions([]);
    setQuery(suggestion.description);
    setSearchError("");
    try {
      const params = new URLSearchParams({ placeId: suggestion.placeId, sessionToken: sessionToken.current });
      const response = await fetch(`/api/maps/places?${params}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load that location.");
      const place = data.place as { formattedAddress?: string; district?: string; zone?: string; pincode?: string; location?: { latitude?: number; longitude?: number } };
      const line1 = place.formattedAddress || suggestion.description;
      onChange({ line1, district: place.district || "", zone: place.zone || "", pincode: place.pincode || "", latitude: place.location?.latitude ?? null, longitude: place.location?.longitude ?? null });
      sessionToken.current = crypto.randomUUID();
      setLocationMessage("");
    } catch (error) {
      setSearchError(error instanceof Error ? error.message : "Could not load that location.");
    }
  };

  const useCurrentLocation = () => {
    if (!window.isSecureContext || !navigator.geolocation) {
      setLocationMessage("This browser does not provide location access. Search for a place or enter the address manually.");
      return;
    }
    setLocating(true);
    setSearchOpen(false);
    setLocationMessage("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        void reverseGeocode(position.coords.latitude, position.coords.longitude).finally(() => setLocating(false));
      },
      (error) => {
        setLocating(false);
        setLocationMessage(error.code === error.PERMISSION_DENIED ? "Location permission was denied. Search or enter the address manually." : "Could not get your location. Search or enter the address manually.");
      },
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 30_000 },
    );
  };

  useEffect(() => {
    if (!hasCoordinates || !mapKey || !mapElement.current || mapRef.current) return;
    let active = true;
    void loadGoogleMaps(mapKey).then((maps) => {
      if (!active || !mapElement.current) return;
      const center = { lat: value.latitude!, lng: value.longitude! };
      const map = new maps.Map(mapElement.current, { center, zoom: 16, mapTypeControl: false, streetViewControl: false, fullscreenControl: false, clickableIcons: false });
      const marker = new maps.Marker({ position: center, map, draggable: true, title: "Delivery location" });
      mapRef.current = map;
      markerRef.current = marker;
      map.addListener("click", (event) => {
        if (!event.latLng) return;
        const point = { lat: event.latLng.lat(), lng: event.latLng.lng() };
        marker.setPosition(point);
        void reverseGeocode(point.lat, point.lng);
      });
      marker.addListener("dragend", () => {
        const point = marker.getPosition();
        if (point) void reverseGeocode(point.lat(), point.lng());
      });
    }).catch(() => setLocationMessage("Map preview could not load. You can still save the address or open the pin in Google Maps."));
    return () => {
      active = false;
      if (mapRef.current) window.google?.maps?.event.clearInstanceListeners(mapRef.current);
      if (markerRef.current) window.google?.maps?.event.clearInstanceListeners(markerRef.current);
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [hasCoordinates, mapKey]);

  useEffect(() => {
    if (!hasCoordinates) return;
    const point = { lat: value.latitude!, lng: value.longitude! };
    mapRef.current?.setCenter(point);
    markerRef.current?.setPosition(point);
  }, [hasCoordinates, value.latitude, value.longitude]);

  return <div className="grid gap-2 md:col-span-2">
    <label className="block text-[12px] font-semibold uppercase text-text-muted" htmlFor="address-search">Find your delivery location</label>
    <div className="flex flex-col gap-2 sm:flex-row">
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
        <input id="address-search" value={query} onFocus={() => setSearchOpen(true)} onChange={(event) => { setQuery(event.target.value); setSearchOpen(true); }} autoComplete="off" className="w-full pl-10" placeholder="Search street, neighbourhood or landmark" aria-controls={suggestions.length ? "address-suggestions" : undefined} />
        {suggestions.length ? <ul id="address-suggestions" aria-label="Location suggestions" className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-[6px] border border-border-light bg-card shadow-lg">
          {suggestions.map((suggestion) => <li key={suggestion.placeId}><button type="button" onClick={() => void selectSuggestion(suggestion)} className="block w-full border-b border-border-light px-3 py-2 text-left last:border-0 hover:bg-[var(--bg-surface)]"><span className="block truncate text-[13px] font-semibold text-text-primary">{suggestion.mainText}</span><span className="block truncate text-[11px] text-text-muted">{suggestion.secondaryText}</span></button></li>)}
          {suggestions.some((item) => !item.placeId.startsWith("area:")) && <li className="flex justify-end p-2"><img src="https://maps.gstatic.com/mapfiles/api-3/images/google4.png" alt="Google" width="51" height="17" /></li>}
        </ul> : null}
      </div>
      <button type="button" onClick={useCurrentLocation} disabled={locating} className="inline-flex h-12 shrink-0 items-center gap-2 rounded-[6px] border border-border-light px-3 text-[12px] font-semibold text-text-primary hover:border-fb-pink disabled:opacity-60"><LocateFixed className="h-4 w-4" />{locating ? "Locating" : "Use current location"}</button>
    </div>
    {searching ? <p className="text-[11px] text-text-muted" role="status">Searching mapped places…</p> : null}
    {searchError ? <p className="text-[11px] text-text-muted" role="status">{searchError}</p> : null}
    {locationMessage ? <p className="text-[11px] text-text-muted" role="status">{locationMessage}</p> : null}
    {hasCoordinates ? <>
      {mapKey ? <div ref={mapElement} className="h-48 overflow-hidden rounded-[6px] border border-border-light" aria-label="Map showing delivery location" /> : <div className="flex items-center justify-between gap-3 rounded-[6px] bg-[var(--bg-surface)] p-3 text-[11px] text-text-muted"><span>Delivery location selected</span><a className="shrink-0 font-semibold text-fb-pink" href={`https://www.google.com/maps/search/?api=1&query=${value.latitude},${value.longitude}`} target="_blank" rel="noreferrer"><MapPin className="mr-1 inline h-3.5 w-3.5" />Open map</a></div>}
      <p className="text-[10px] text-text-muted">Google Maps data · Location access is requested only when you choose it.</p>
    </> : null}
  </div>;
}
